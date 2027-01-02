from playwright.sync_api import sync_playwright
import subprocess,time,os
server=subprocess.Popen(["./node_modules/.bin/next","start","-H","127.0.0.1","-p","3121"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(2)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox","--disable-dev-shm-usage","--no-proxy-server"])
  page=b.new_page(viewport={"width":1440,"height":900})
  fixture={"projects":[{"id":"viannalegal","name":"ViannaLegal"}],"proposals":[],"discussion":[],"missions":[],"truncated":{},"ready":{"viannalegal":False}}
  page.route("**/api/command/workspace",lambda route:route.fulfill(json=fixture))
  page.goto("http://127.0.0.1:3121/command/workspace",timeout=12000)
  page.get_by_role("heading",name="Luiz · Direção").wait_for(timeout=10000)
  for s in ["Oportunidades","Projetos","Marketing","Decisões","Resultados","Direção"]:
   page.get_by_role("navigation",name="Menu principal").get_by_role("button",name=s).click()
   page.get_by_role("heading",name=s,exact=True,level=1).wait_for()
   print("OK",s)
  page.set_viewport_size({"width":390,"height":844})
  page.get_by_role("heading",name="Luiz · Direção").wait_for()
  assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 2")
  print("OK mobile sem overflow")
  b.close()
finally:
 server.terminate()
