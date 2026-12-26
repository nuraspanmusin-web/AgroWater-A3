import asyncio,os,subprocess
from pathlib import Path
from playwright.async_api import async_playwright
async def run():
 server=subprocess.Popen(['node','server.mjs'],stdout=subprocess.PIPE,env={**os.environ,'PORT':'0'})
 try:
  root=server.stdout.readline().decode().split()[2]
  async with async_playwright() as pw:
   b=await pw.chromium.launch(executable_path=os.environ['CHROME'])
   p=await b.new_page(viewport={'width':1440,'height':930})
   p.set_default_timeout(7000)
   errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   logs=[];p.on('request',lambda r:logs.append(r.url) if 'api/requests?' in r.url else None)
   async def shot(n):
    await p.wait_for_timeout(380)
    await p.screenshot(path='docs/'+n+'.png')
   async def click(t):await p.get_by_text(t,exact=True).first.click()
   async def login(role):
    await click(role);await click('Войти');await p.locator('.ticket').first.wait_for()
   async def logout():await p.get_by_role('button',name='Выйти').click();await p.locator('.person').first.wait_for()
   await p.goto(root)
   await p.locator('.person').first.wait_for()
   await shot('login')
   await login('Пользователь')
   assert await p.locator('.ticket').count()==10
   await shot('board')
   field=p.get_by_label('Поиск',exact=True)
   logs.clear()
   await field.press_sequentially('Атбасар',delay=45)
   await p.wait_for_timeout(850)
   assert len(logs)==1,logs
   await p.locator('.ticket').first.click();await click('История')
   await p.reload();await p.locator('.history').wait_for()
   assert await field.input_value()=='Атбасар'
   await shot('history')
   await click('К списку')
   await click('Проверка API')
   await click('Вызвать ошибку 503')
   await p.get_by_text('Повторить',exact=True).wait_for()
   await click('Проверка API');await shot('fault')
   await click('Повторить');await p.locator('.ticket').first.wait_for()
   await click('Проверка API');await p.locator('input[type=checkbox]').check();await click('Проверка API')
   await field.fill('Зеренда');await p.wait_for_timeout(510);await field.fill('Аршалы')
   await p.wait_for_timeout(2550)
   assert all('Аршалы' in t for t in await p.locator('.ticket b').all_inner_texts()) and await p.locator('.ticket').count()>0
   print('search, deep links, race and recovery OK',flush=True)
   await click('Новая заявка');await p.locator('input[name=site]').fill('Атбасар / 31');await shot('create')
   await click('Отправить на проверку');await p.locator('dl').wait_for()
   assert p.url.endswith('requests/1031')
   await p.goto(root+'requests/1029');await p.get_by_text('403 · Недостаточно прав',exact=True).wait_for()
   await p.goto(root+'audit');await p.get_by_text('403 · Доступ закрыт',exact=True).wait_for()
   await shot('denied')
   await logout();await login('Менеджер')
   await click('Согласование')
   await p.locator('a[href="/queue/1031"]').click();await p.locator('dl').wait_for()
   await shot('decision');await click('Согласовать')
   await p.locator('aside .approved').wait_for()
   await logout();await login('Администратор');await click('Журнал')
   await p.get_by_text('Согласована № 1031',exact=True).wait_for()
   await shot('audit');await logout()
   await p.set_viewport_size({'width':390,'height':844})
   await shot('mobile-login')
   await login('Пользователь');await shot('mobile')
   await p.locator('.ticket').first.click();await click('История')
   await p.get_by_text('Данияр Алиев',exact=True).wait_for()
   assert await p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   print('roles, creation, approval, audit, mobile OK',errors)
   assert not errors
   await b.close()
 finally:
  server.terminate();server.wait()
asyncio.run(run())
