import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'

test('ordinary auth stays separate and inactive staff cannot log in', async () => {
  const url = new URL(process.env.DATABASE_URL)
  assert.match(url.pathname,/^\/barbit_demo(_[a-z0-9]+)*$/)
  const schema = 'ordinary_' + randomUUID().replaceAll('-','')
  const admin = new pg.Client({connectionString:url.href})
  await admin.connect()
  await admin.query('CREATE SCHEMA ' + schema)
  url.searchParams.set('options','-c search_path=' + schema)
  process.env.DATABASE_URL = url.href
  process.env.DEMO_MODE = 'false'
  process.env.NOTIFICATION_TRANSPORT = 'fake'
  const require = createRequire(import.meta.url)
  const { db } = require('../src/db/pool.ts')
  const app = require('../src/index.ts').buildApp()
  try {
    assert.equal((await db.query('SELECT current_schema() AS name')).rows[0].name,schema)
    for (const file of readdirSync('src/db/migrations').filter(x=>x.endsWith('.sql')).sort()) {
      await db.query(readFileSync('src/db/migrations/'+file,'utf8'))
    }
    const post = (url,payload) => app.inject({url,method:'POST',payload})
    assert.equal((await post('/demo/session',{role:'owner'})).statusCode,404)
    const credentials = {email:'owner@example.test',password:randomUUID()}
    const shop = {shopName:'Local Studio',shopCity:'Roma',ownerName:'Test Owner'}
    const owner = await post('/auth/register',{...credentials,...shop})
    assert.equal(owner.statusCode,201)
    assert.equal((await post('/auth/login',credentials)).statusCode,200)
    const invite = await app.inject({method:'POST',url:'/barbers/invite',
      headers:{authorization:'Bearer '+owner.json().token},payload:{email:'team@example.test'}})
    assert.equal(invite.statusCode,200)
    const {token} = (await db.query('SELECT token FROM invite_tokens')).rows[0]
    const staff = {email:'team@example.test',password:randomUUID()}
    const accepted = await post('/invite/'+token+'/accept',{name:'Test Barber',password:staff.password})
    assert.equal(accepted.statusCode,201)
    assert.equal((await post('/auth/login',staff)).statusCode,200)
    await db.query('UPDATE barbers SET is_active=false')
    assert.equal((await post('/auth/login',staff)).statusCode,403)
    assert.equal((await post('/auth/login',credentials)).statusCode,200)
    const {id} = (await db.query('SELECT b.id FROM barbers b JOIN users u ON u.id=b.user_id WHERE u.email=$1',[staff.email])).rows[0]
    const removed = await app.inject({method:'DELETE',url:'/barbers/'+id,
      headers:{authorization:'Bearer '+owner.json().token}})
    assert.equal(removed.statusCode,204)
    assert.equal((await db.query('SELECT id FROM barbers WHERE id=$1',[id])).rowCount,0)
    assert.equal((await db.query('SELECT id FROM users WHERE email=$1',[staff.email])).rowCount,0)
    let response
    for (let i=0;i<16;i++) response=await post('/auth/otp/verify',{})
    assert.equal(response.statusCode,429)
    assert.equal(response.json().code,'RATE_LIMITED')
  } finally {
    await app.close()
    await db.end()
    await admin.query('DROP SCHEMA '+schema+' CASCADE')
    await admin.end()
  }
})
