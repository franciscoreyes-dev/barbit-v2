import { expect, test, type Page } from '@playwright/test'

function dateInMilan(delta: number) {
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Rome',dateStyle:'short'}).format(new Date())
  const d = new Date(today + 'T12:00Z')
  d.setUTCDate(d.getUTCDate()+delta)
  return d.toISOString().slice(0,10)
}
const button = (page:Page,name:string|RegExp) => page.getByRole('button',{name,exact:typeof name==='string'})
const link = (page:Page,name:string|RegExp) => page.getByRole('link',{name,exact:typeof name==='string'})
async function check(page:Page, name?:string) {
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  if (name && process.env.CAPTURE) {
    // Capture mobile staff screens as seen, with navigation anchored at the bottom.
    const fixedNav = await page.locator('nav.fixed').evaluateAll(nodes => nodes.some(el => getComputedStyle(el).position === 'fixed'))
    await page.screenshot({path:'../docs/screenshots/'+name+'.png',fullPage:!fixedNav,animations:'disabled'})
  }
}

async function checkCover(page: Page) {
  const cover = page.locator('.studio-gallery')
  await expect(cover).toBeVisible()
  await expect.poll(() => cover.evaluate(el => {
    const rect = el.getBoundingClientRect()
    const header = document.querySelector('.app-head')!.getBoundingClientRect()
    const stacked = innerWidth <= 850
    return Math.max(
      Math.abs(rect.left), Math.abs(rect.top - header.bottom),
      Math.abs(rect.width - document.documentElement.clientWidth / (stacked ? 1 : 2)),
      Math.abs(rect.height - (innerHeight - header.height) / (stacked ? 2 : 1)),
    )
  })).toBeLessThan(1)
  await expect(cover).toHaveCSS('border-radius', '0px')
}

async function chooseService(page:Page) {
  const next = button(page, /Choose date & time/)
  await expect(next).toBeDisabled()
  await page.getByRole('radio', { name: 'Andrea Riva' }).check()
  await expect(next).toBeDisabled()
  await page.getByRole('radio', { name: /Classic Cut/ }).check()
  await check(page)
  await next.click()
  await expect(page.locator('#booking-date')).toBeVisible()
}

async function begin(page:Page) {
  await page.goto('/')
  await button(page,/^Customer/).click()
  await link(page,/Officina Barber/).click()
  await checkCover(page)
  await chooseService(page)
  await page.locator('#booking-date').fill(dateInMilan(4))
  await expect(button(page,'09:00')).toBeVisible()
}
async function verify(page:Page) {
  await button(page,'09:00').click()
  await button(page,/Continue/).click()
  await button(page,'Send demo code').click()
  await button(page,'Use code').click()
  await button(page,'Confirm booking').click()
}

for (const width of [360,768,1440]) {
  test('customer to barber to owner and back at '+width,async({page})=>{
    await page.setViewportSize({width,height:width===360?800:900})
    await page.goto('/')
    await expect(button(page,/^Customer/)).toBeVisible()
    await checkCover(page)
    await check(page,'roles-'+width)
    await page.keyboard.press('Tab')
    await expect(link(page,'Barbit')).toBeFocused()
    await begin(page)
    await check(page,'booking-'+width)
    await verify(page)
    await expect(page.getByText('Booking confirmed!')).toBeVisible()
    await check(page)
    await button(page,'Barber').click()
    const appointment = page.getByRole('article',{name:/09:00.*Matteo Villa.*Classic Cut/})
    await expect(appointment).toBeVisible()
    await check(page,'barber-'+width)
    await button(page,'Owner').click()
    await expect(appointment).toBeVisible()
    await check(page)
    await button(page,'Luca Conti').click()
    await expect(appointment).toHaveCount(0)
    await button(page,'All').click()
    await expect(appointment).toBeVisible()
    await link(page,'Stats').click()
    await expect(page.getByText('Completed appointments only')).toBeVisible()
    await check(page,'stats-'+width)
    await button(page,'Customer').click()
    await link(page,'My appointments').click()
    const row=page.getByRole('article').filter({hasText:'09:00'})
    await row.getByRole('button',{name:'Cancel appointment'}).click()
    await button(page,'Yes, cancel').click()
    await expect(row.getByText('Cancelled')).toBeVisible()
    await check(page)
    const language = button(page,'Switch to Italian')
    await expect(language.locator('svg.lucide-languages')).toBeVisible()
    await expect(language.getByText('IT')).toBeVisible({ visible: width >= 768 })
    await language.click()
    await expect(button(page,'Passa all’inglese')).toBeVisible()
    await expect(page.getByText('I miei appuntamenti')).toBeVisible()
    await check(page)
    await button(page,'Titolare').click()
    await link(page,'Statistiche').click()
    await expect(page.getByText('Solo appuntamenti completati')).toBeVisible()
    await check(page,width===768?'statistiche-it':undefined)
  })
}

test('real 409 retains verified identity and excludes the taken time',async({page})=>{
  await begin(page)
  // Submit a second real request just before the UI posts the same slot.
  await page.route('**/appointments',async route=>{
    const first = await route.fetch()
    expect(first.status()).toBe(201)
    await route.continue()
  },{times:1})
  await verify(page)
  await expect(page.getByText('Choose another time')).toBeVisible()
  await button(page,'09:30').click()
  await expect(button(page,'09:00')).toHaveCount(0)
  await button(page,/Continue/).click()
  await button(page,'Confirm booking').click()
  await expect(page.getByText('Booking confirmed!')).toBeVisible()
})

test('direct access, search empty state, retry and private reset',async({page})=>{
  await page.goto('/')
  await button(page,/^Customer/).click()
  await page.locator('#search-name').fill('Missing')
  await expect(page.getByText(/No shops found/)).toBeVisible()
  await page.locator('#search-name').fill('Officina')
  await link(page,/Officina Barber/).click()
  await chooseService(page)
  await page.reload()
  await expect(page.locator('#booking-date')).toBeVisible()
  const url = new URL(page.url())
  await page.goto(url.pathname+'/confirm')
  await expect(button(page,/Classic Cut/)).toBeVisible()
  await page.route('**/slots?*',route=>route.fulfill({status:503,json:{code:'TEST'}}))
  await button(page,/Classic Cut/).click()
  await expect(button(page,'Try again')).toBeVisible()
  await page.unroute('**/slots?*')
  await button(page,'Try again').click()
  await page.locator('#booking-date').fill(dateInMilan(4))
  await button(page,'09:00').click()
  await button(page,'Change service').click()
  await button(page,/Signature Fade/).click()
  await expect(page.locator('#booking-date')).toBeVisible()
  await expect(button(page,/Continue/)).toBeDisabled()
  await page.reload()
  await expect(page.getByText(/Signature Fade/)).toBeVisible()
  await button(page,'Reset demo').click()
  await button(page,'Confirm').click()
  await expect(link(page,/Officina Barber/)).toBeVisible()
})

test('staff operations and local invite',async({page})=>{
  await page.setViewportSize({width:360,height:800})
  await page.goto('/')
  await button(page,/^Barber/).click()
  await page.locator('#cal-date').fill(dateInMilan(-1))
  const past = page.getByRole('article',{name:/16:00.*Nico/})
  await past.getByRole('button',{name:'Complete'}).click()
  await expect(past.getByText('Completed')).toBeVisible()
  await link(page,'Services').click()
  await page.getByLabel('Service name').fill('Studio Trim')
  await page.getByLabel('Duration (min)').fill('25')
  await page.getByLabel('Price (€)').fill('23')
  await button(page,'Add service').click()
  await expect(page.getByText('Studio Trim')).toBeVisible()
  await check(page)
  await link(page,'Schedule').click()
  await button(page,'Save schedule').click()
  await expect(button(page,'Saved').locator('svg.lucide-check')).toBeVisible()
  await page.getByLabel('Exception date').fill(dateInMilan(6))
  await page.getByLabel('Day off').check()
  await button(page,'Add exception').click()
  await expect(page.getByText('Exception saved')).toBeVisible()
  await check(page)
  await button(page,'Owner').click()
  await link(page,'Settings').click()
  await page.locator('#city').fill('Verona')
  await button(page,'Save').click()
  await expect(button(page,'Saved').locator('svg.lucide-check')).toBeVisible()
  await check(page)
  await link(page,'Barbers').click()
  await page.locator('#invite-email').fill('alex@example.test')
  await button(page,'Invite').click()
  await expect(button(page,/Invitation ready/)).toBeVisible()
  await expect(button(page,'Inbox').locator('.inbox-dot')).toBeVisible()
  await check(page)
  await button(page,'Inbox').click()
  await expect(page.locator('.inbox-dot')).toHaveCount(0)
  await link(page,'Open staff invitation').click()
  await button(page,'Activate account').click()
  await expect(page.getByText('My calendar')).toBeVisible()
})

test('mobile booking keeps actions visible and tracks unread messages across reloads', async ({page}) => {
  await page.setViewportSize({width: 320, height: 640})
  await page.goto('/')
  await button(page, /^Customer/).click()
  await link(page, /Officina Barber/).click()
  const dot = page.locator('.inbox-dot')
  const bar = page.locator('.booking-bar')
  async function checkBars() {
    await expect(bar).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(() => page.locator('.app-head').evaluate(el => el.getBoundingClientRect().top)).toBe(0)
    await expect.poll(() => bar.evaluate(el => el.getBoundingClientRect().bottom - innerHeight)).toBe(0)
    await check(page)
  }

  await checkBars()
  await chooseService(page)
  await page.locator('#booking-date').fill(dateInMilan(4))
  await expect(button(page, '09:00')).toBeVisible()
  await checkBars()
  await expect(button(page, 'Continue')).toBeDisabled()
  await button(page, '09:00').click()
  await button(page, /Continue/).click()
  await checkBars()
  await button(page, 'Send demo code').click()
  await expect(button(page, 'Use code')).toBeVisible()
  await checkBars()
  await expect(dot).toBeVisible()
  await button(page, 'Inbox').click()
  await expect(dot).toHaveCount(0)
  await button(page, 'Close').click()
  await page.reload()
  await expect(button(page, 'Use code')).toBeVisible()
  await expect(dot).toHaveCount(0)
  await button(page, 'Resend code').click()
  await expect(button(page, 'Code sent')).toBeVisible()
  await expect(dot).toBeVisible()
})

test('settings show the saved shop’s local time after a move', async ({page}) => {
  await page.goto('/')
  await button(page, /^Owner/).click()
  await link(page, 'Settings').click()
  await expect(page.locator('#timezone')).toHaveCount(0)
  const clock = page.locator('form time')
  const localTime = async (timeZone: string) => {
    const instant = await clock.getAttribute('datetime')
    return new Intl.DateTimeFormat('en-GB', {
      timeZone, hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
    }).format(new Date(instant!))
  }
  await expect(clock).toHaveText(await localTime('Europe/Rome'))
  await page.locator('#address').fill('350 5th Avenue')
  await page.locator('#city').fill('New York')
  await button(page, 'Save').click()
  await expect(button(page, 'Saved')).toBeVisible()
  await expect(clock).toHaveText(await localTime('America/New_York'))
})

test('save button shows pending, retry and success without losing edits', async ({page}) => {
  await page.goto('/')
  await button(page, /^Owner/).click()
  await link(page, 'Settings').click()
  const city = page.locator('#city')
  await city.fill('Verona')
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/shops/*', async route => {
    if (route.request().method() !== 'PATCH') return route.continue()
    await pending
    await route.fulfill({ status: 503, json: { code: 'TEST' } })
  })
  const save = button(page, 'Save')
  const width = await save.evaluate(el => {
    // Measure state changes in the browser, independent of Playwright polling.
    const observer = new MutationObserver(() => {
      const state = el.getAttribute('data-feedback')
      if (state === 'pending') performance.mark('saving')
      if (state === 'error') {
        performance.mark('retry')
        observer.disconnect()
      }
    })
    observer.observe(el, { attributes: true, attributeFilter: ['data-feedback'] })
    return el.clientWidth
  })
  await save.click()
  try {
    await expect(button(page, 'Saving…')).toBeDisabled()
    await expect(button(page, 'Saving…').locator('svg.animate-spin')).toBeVisible()
  } finally {
    release()
  }
  const retry = button(page, 'Try again')
  await expect(retry).toBeVisible()
  expect(await retry.evaluate(el => el.clientWidth)).toBe(width)
  const savingDuration = await page.evaluate(() => performance.measure('spinner', 'saving', 'retry').duration)
  expect(savingDuration).toBeGreaterThanOrEqual(450)
  await expect(city).toHaveValue('Verona')
  await page.unroute('**/shops/*')
  await button(page, 'Try again').click()
  await expect(button(page, 'Saved').locator('svg.lucide-check')).toBeVisible()
  expect(await button(page, 'Saved').evaluate(el => el.clientWidth)).toBe(width)
  await city.fill('Roma')
  await expect(button(page, 'Save')).toBeEnabled()
  await button(page, 'Discard changes').click()
  await expect(page.getByRole('status')).toContainText('Changes discarded')
  await expect(city).toHaveValue('Verona')
})

test('booking moves with the date and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await button(page, /^Customer/).click()
  await link(page, /Officina Barber/).click()
  await chooseService(page)
  const results = page.locator('[aria-live="polite"] > .motion-viewport')
  await expect(results).toHaveAttribute('aria-busy', 'false')
  const days = page.locator('.day-strip button')
  const marker = page.locator('.day-marker')
  for (const [index, direction] of [[4, 1], [1, -1]]) {
    await days.nth(index).click()
    await expect.poll(() => results.evaluate(el => {
      const effect = el.firstElementChild?.getAnimations()[0]?.effect as KeyframeEffect | undefined
      return Math.sign(parseFloat(String(effect?.getKeyframes()[0].translate)))
    }), { intervals: [20, 40] }).toBe(direction)
    await expect.poll(async () => Math.abs((await marker.boundingBox())!.x - (await days.nth(index).boundingBox())!.x)).toBeLessThan(1)
    await check(page)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await days.nth(3).click()
  await expect(results).toHaveAttribute('aria-busy', 'false')
  expect(await results.evaluate(el => el.firstElementChild?.getAnimations().length)).toBe(0)
})
