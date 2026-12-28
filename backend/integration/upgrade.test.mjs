import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'

test('v1 empty-slot race, upgrade refusal and GiST enforcement', async () => {
  const url = new URL(process.env.DATABASE_URL)
  assert.match(url.pathname, /^\/barbit_demo(_[a-z0-9]+)*$/)
  const schema = 'upgrade_' + randomUUID().replaceAll('-', '')
  const pool = new pg.Pool({connectionString:url.href, max:2})
  const [a,b] = await Promise.all([pool.connect(), pool.connect()])
  try {
    await a.query('CREATE SCHEMA ' + schema)
    for (const c of [a,b]) await c.query('SET search_path TO ' + schema + ',public')
    const files = readdirSync('src/db/migrations').filter(x=>x.endsWith('.sql')).sort()
    const sql = file => readFileSync('src/db/migrations/' + file,'utf8')
    for (const file of files.slice(0,13)) await a.query(sql(file))
    const id = async q => (await a.query(q+' RETURNING id')).rows[0].id
    const shop = await id("INSERT INTO shops(name,slug) VALUES('Synthetic','synthetic')")
    const barber = await id(`INSERT INTO barbers(name,shop_id) VALUES('Test','${shop}')`)
    const service = await id(`INSERT INTO barber_services(barber_id,name,duration_minutes,price) VALUES('${barber}','Trim',30,20)`)
    const customers = await Promise.all(['0001','0002'].map(phone=>id(`INSERT INTO customers(phone,shop_id) VALUES('${phone}','${shop}')`)))
    const start='2035-02-01T10:00Z', end='2035-02-01T10:30Z'
    const insert=(c,i)=>c.query('INSERT INTO appointments(shop_id,barber_id,barber_service_id,customer_id,start_time,end_time) VALUES($1,$2,$3,$4,$5,$6)',[shop,barber,service,customers[i],start,end])
    // Both clients pass the old guard before either INSERT.
    await Promise.all([a,b].map(async c=>{
      await c.query('BEGIN')
      const result=await c.query("SELECT id FROM appointments WHERE barber_id=$1 AND status!='cancelled' AND tstzrange(start_time,end_time) && tstzrange($2,$3) FOR UPDATE",[barber,start,end])
      assert.equal(result.rowCount,0)
    }))
    await Promise.all([insert(a,0),insert(b,1)])
    await Promise.all([a.query('COMMIT'),b.query('COMMIT')])
    assert.equal((await a.query('SELECT * FROM appointments')).rowCount,2)
    console.log('v1: two independent committed bookings for one empty slot')
    const changes=files.slice(13)
    assert.ok(changes.length, 'v2 migration required')
    await assert.rejects(a.query(sql(changes[0])),/exclusion|overlap/i)
    assert.equal((await a.query('SELECT * FROM appointments')).rowCount,2)
    await a.query("UPDATE appointments SET status='cancelled' WHERE customer_id=$1",[customers[1]])
    for (const file of changes) await a.query(sql(file))
    await assert.rejects(insert(b,1), {code:'23P01'})
    const shifted = (id, delta) => b.query(`INSERT INTO appointments(shop_id,barber_id,barber_service_id,customer_id,start_time,end_time)
      VALUES($1,$2,$3,$4,$5::timestamptz + make_interval(mins=>$7),$6::timestamptz + make_interval(mins=>$7))`,
      [shop,barber,service,id,start,end,delta])
    await assert.rejects(shifted(customers[1],15), {code:'23P01'})
    await shifted(customers[1],30)
    await a.query("UPDATE barber_services SET price=400,name='Changed'")
    const rows=(await a.query('SELECT service_name,service_price FROM appointments')).rows
    assert.deepEqual(rows,[0,1,2].map(()=>({service_name:'Trim',service_price:'20.00'})))
  } finally {
    for (const c of [a,b]) await c.query('ROLLBACK')
    await a.query('DROP SCHEMA '+schema+' CASCADE')
    a.release()
    b.release()
    await pool.end()
  }
})
