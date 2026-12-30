import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { Temporal } from '@js-temporal/polyfill'

assert.equal(process.env.DEMO_MODE,'true')
assert.match(new URL(process.env.DATABASE_URL).pathname,/^\/barbit_demo(_[a-z0-9]+)*$/)
process.env.NOTIFICATION_TRANSPORT = 'fake'
const require = createRequire(import.meta.url)
const { db } = require('../src/db/pool.ts')
const { buildApp } = require('../src/index.ts')
const app = buildApp()
after(async () => { await app.close(); await db.end() })

async function request(visitor, method, url, payload, expected=200) {
  const headers = {}
  if (visitor) headers['x-demo-session'] = visitor.sessionId
  if (visitor?.token) headers.authorization = 'Bearer ' + visitor.token
  const res = await app.inject({method,url,payload,headers})
  const body = res.body ? res.json() : null
  assert.ok([expected].flat().includes(res.statusCode),
    method + ' ' + url.split('?')[0] + ' got ' + res.statusCode + ' ' + body?.code)
  return body
}
const role = (who,role) => request(who,'POST','/demo/session',{role})
const get = (who,path) => request(who,'GET',path)
const day = delta => Temporal.Now.plainDateISO('Europe/Rome').add({days:delta}).toString()
const slots = (who,barber,service,date) => get(who,`/barbers/${barber}/slots?serviceId=${service}&date=${date}`)
async function otp(visitor) {
  const contact = {shopId:visitor.shopId,phone:'+390000000002'}
  await request(visitor,'POST','/auth/otp/send',contact)
  const [message] = await get(visitor,'/demo/inbox')
  assert.equal(message.kind,'otp')
  const verify = { ...contact, code:message.code }
  const {token} = await request(visitor,'POST','/auth/otp/verify',verify)
  await request(visitor,'POST','/auth/otp/verify',verify,400)
  return {...visitor,token}
}

test('cross-origin clients can preflight calendar and booking mutations', async () => {
  const origin = process.env.FRONTEND_URL || 'http://localhost:5173'
  for (const method of ['PATCH','PUT','DELETE']) {
    const response = await app.inject({method:'OPTIONS',url:'/appointments/example',headers:{
      origin, 'access-control-request-method':method,
      'access-control-request-headers':'authorization,x-demo-session,content-type',
    }})
    assert.equal(response.statusCode,204)
    assert.equal(response.headers['access-control-allow-origin'],origin)
    assert.ok(response.headers['access-control-allow-methods'].split(/, */).includes(method))
  }
})

test('isolation, invitation, JWT scope, reset and expiry', async () => {
  const [one,two] = await Promise.all([role(null,'owner'),role(null,'owner')])
  assert.notEqual(one.shopId,two.shopId)
  const shops = await get(one,'/shops/search')
  assert.equal(shops.length,12)
  assert.ok(shops.some(s=>s.id===one.shopId))
  assert.ok((await get(two,'/shops/search')).every(s=>!shops.some(a=>a.id===s.id)))
  const rome = shops.find(s=>s.city==='Roma')
  const profile = await get(one,'/shops/'+rome.slug)
  assert.equal(profile.barbers.length,3)
  const target = {role:'owner',shopId:rome.id}
  const owner = await request(one,'POST','/demo/session',target)
  assert.equal((await get(owner,'/shops/mine')).id,rome.id)
  await request(two,'POST','/demo/session',target,404)
  process.env.DEMO_MAX_SESSIONS='2'
  try {
    assert.equal((await request(null,'POST','/demo/session',{role:'customer'},503)).code,'DEMO_BUSY')
    assert.equal((await role(one,'customer')).shopId,one.shopId)
  } finally { delete process.env.DEMO_MAX_SESSIONS }
  await request({...two,token:one.token},'GET','/shops/mine',undefined,401)
  await request(one,'POST','/barbers/invite',{email:'test@example.test'})
  const [message] = await get(one,'/demo/inbox')
  assert.equal(message.kind,'invite')
  assert.deepEqual(await get(two,'/demo/inbox'),[])
  await request(two,'GET','/invite/'+message.token,undefined,404)
  await request(two,'PATCH','/shops/'+two.shopId,{city:'Verona'},204)
  const fresh = await request(one,'POST','/demo/reset',{role:'customer'})
  assert.notEqual(one.sessionId,fresh.sessionId)
  await request(one,'GET','/shops/search',undefined,401)
  assert.equal((await get(two,'/shops/mine')).city,'Verona')
  assert.deepEqual(await get(fresh,'/demo/inbox'),[])
  const now = Date.now
  try {
    Date.now = () => now()+3*3600000
    await request(fresh,'GET','/shops/search',undefined,401)
  } finally { Date.now=now }
})

test('rejects unusable profiles, malformed filters and inactive barber sessions', async () => {
  const owner = await role(null,'owner')
  const shop = '/shops/'+owner.shopId
  for (const name of ['Search','Mine','!!!']) {
    await request(owner,'PATCH',shop,{name},409)
  }
  for (const params of ['from=0000-01-01&to=2025-01-01','from=2025-01-01&to=2025-01-03&barberIds=x&barberIds=y']) {
    await request(owner,'GET',shop+'/stats?'+params,undefined,422)
  }
  const who = await role(owner,'barber')
  const path = '/barbers/'+owner.barberId
  await request(owner,'DELETE',path,undefined,409)
  const exceptions = await get(owner,path+'/exceptions')
  await request(owner,'PATCH',path,{is_active:false},204)
  assert.deepEqual(await get(owner,path+'/exceptions'),exceptions)
  await request(who,'GET','/shops/mine',undefined,401)
  const failed = await request(owner,'POST','/demo/session',{role:'barber'},409)
  assert.equal(failed.code,'DEMO_BARBER_INACTIVE')
  await request(owner,'PATCH',path,{is_active:true},204)
  assert.equal((await get(await role(owner,'barber'),'/shops/mine')).id,owner.shopId)
})

test('concurrent OTP requests leave the newest inbox code usable exactly once', async () => {
  const visitor = await role(null,'customer')
  const contact = {shopId: visitor.shopId,phone: visitor.phone}
  await Promise.all([1,2].map(()=>request(visitor,'POST','/auth/otp/send',contact)))
  const [latest,old] = await get(visitor,'/demo/inbox')
  const verify = code => request(visitor,'POST','/auth/otp/verify',{...contact,code},[200,400])
  assert.ok((await verify(latest.code)).token)
  assert.equal((await verify(old.code)).code,'OTP_INVALID')
  assert.equal((await verify(latest.code)).code,'OTP_INVALID')
})

test('two customer race, retry, staff calendars, other barber and cancellation', async () => {
  const customer = await role(null,'customer')
  const second = await otp(customer)
  const date = day(5)
  const {barbers} = await get(customer,'/shops/'+customer.slug)
  const barber = barbers.find(b=>b.id===customer.barberId)
  const other = barbers.find(b=>b.id!==barber.id)
  const cut = b => b.services.find(s=>s.name==='Classic Cut').id
  const [startTime] = await slots(customer,barber.id,cut(barber),date)
  assert.ok(startTime)
  const book = (who,b=barber) => request(who,'POST','/appointments',
    {barberId:b.id, serviceId:cut(b),startTime},[201,409])
  const result = await Promise.all([book(customer),book(second)])
  assert.equal(result.filter(r=>r.code==='SLOT_TAKEN').length,1)
  const winner = result.findIndex(r=>r.id)
  const {id} = result[winner]
  const client = [customer,second][winner]
  assert.equal((await book(client)).code,'SLOT_TAKEN')
  assert.equal((await get(client,'/demo/inbox')).filter(m=>m.kind==='confirmation').length,1)
  assert.ok((await book(client,other)).id)
  const staff = await role(client,'barber')
  const owner = await role(staff,'owner')
  const calendar = () => get(staff,`/barbers/${barber.id}/appointments?date=${date}`)
  assert.deepEqual((await calendar()).map(a=>a.id),[id])
  const agenda = await get(owner,`/shops/${owner.shopId}/appointments?date=${date}`)
  assert.equal(agenda.length,2)
  assert.equal(agenda.filter(a=>a.id===id).length,1)
  assert.ok((await get(client,'/appointments/mine')).some(a=>a.id===id))
  await request(client,'DELETE','/appointments/'+id,undefined,204)
  assert.equal((await calendar()).length,0)
  assert.ok((await book(client)).id)
})

test('weekly closure, exceptional opening, validation and shop-midnight boundaries', async () => {
  const who = await role(null,'barber')
  const owner = await role(who,'owner')
  const customer = await role(who,'customer')
  const date = day(7)
  const base = '/barbers/'+who.barberId
  const serviceId = (await get(who,base+'/services')).find(s=>s.name==='Classic Cut').id
  const days = await get(who,base+'/schedule')
  await request(who,'PUT',base+'/schedule',{days:days.map(d=>({...d,is_working:false}))},204)
  const available = () => slots(customer,who.barberId,serviceId,date)
  assert.deepEqual(await available(),[])
  const open = {date,is_off:false,start_time:'00:00',end_time:'01:00'}
  await request(who,'POST',base+'/exceptions',open,201)
  const times = await available()
  assert.equal(times.length,2)
  assert.equal(Temporal.Instant.from(times[0]).toZonedDateTimeISO('Europe/Rome').hour,0)
  const payload = {barberId:who.barberId,serviceId,startTime:times[0]}
  await request(customer,'POST','/appointments',payload,201)
  const stats = date => get(owner,`/shops/${who.shopId}/stats?from=${date}&to=${date}&barberIds=${who.barberId}`)
  assert.equal((await stats(date)).totalConfirmed,1)
  assert.equal((await stats(day(6))).totalConfirmed,0)
  assert.equal((await get(who,base+'/appointments?date='+date)).length,1)
  await request(who,'POST',base+'/exceptions',{date,is_off:true},201)
  assert.deepEqual(await available(),[])
  await request(customer,'POST','/appointments',{...payload,startTime:times[1]},[409,422])
})

test('completed revenue survives repricing and service deactivation, terminal states stay final',async()=>{
  const owner = await role(null,'owner')
  const barber = await role(owner,'barber')
  const date = day(-1)
  const base = '/barbers/'+owner.barberId
  const stats = () => get(owner,`/shops/${owner.shopId}/stats?from=${date}&to=${date}&barberIds=${owner.barberId}`)
  const before = await stats()
  assert.equal(before.revenue,30)
  assert.equal(before.expectedRevenue,38)
  const services = await get(barber,base+'/services')
  const path = base+'/services/'+services.find(s=>s.name==='Classic Cut').id
  await request(barber,'PATCH',path,{price:99,name:'Renamed'},204)
  await request(barber,'DELETE',path,undefined,204)
  await request(barber,'DELETE',path+'/permanent',undefined,409)
  assert.deepEqual(await stats(),before)
  const past = await get(barber,base+'/appointments?date='+date)
  const id = past.find(a=>a.status==='confirmed').id
  await request(barber,'PATCH','/appointments/'+id+'/status',{status:'completed'},204)
  await request(barber,'PATCH','/appointments/'+id+'/status',{status:'no_show'},[409,422])
  const after = await stats()
  assert.equal(after.revenue,68)
  assert.equal(after.expectedRevenue,0)
  assert.equal(after.totalCompleted,2)
  assert.equal(after.serviceBreakdown.reduce((sum,s)=>sum+s.revenue,0),68)
  assert.equal(after.busiestHours[0].hour,10)
})
