import json,re
from playwright.sync_api import sync_playwright
# Corre com duas apps locais (next start): porta 3101 = main, porta 3102 = PR 38. Dados fictícios.
import os
S=os.environ.get('SHOTS','shots/')
os.makedirs(S,exist_ok=True)
iso='2026-12-28T10:00:00Z'
def mis(i,st,obj,**k): return {'id':f'00000000-0000-4000-8000-00000000000{i}','project_id':'viannalegal','revision':1,'created_at':iso,'updated_at':iso,'mission':{'status':st,'objective':obj,'criteria':['Citar fonte'],**k}}
M=[mis(1,'draft','Preparar campanha'),mis(2,'running','Pesquisar temas',executor='anthropic'),mis(3,'validated','Guia nacionalidade',executor='anthropic',artifact='Texto entregue '*30,review={'provider':'openai','conformity':True,'quality':True,'evidence':['ok']}),mis(4,'blocked','Missão bloqueada',reason='Limite')]
PR=[{'id':'viannalegal','name':'ViannaLegal','status':'ativo'},{'id':'mesaflow','name':'MesaFlow','status':'ativo'}]+[{'id':f'p{i}','name':f'Agente projeto {i}','status':'ativo'} for i in range(33)]
legacy={'missions':M,'messages':[{'id':'1','body':'Olá','created_at':iso}],'executionAvailable':False}
ws={'projects':PR,'proposals':[],'discussion':[],'missions':M,'ready':{},'truncated':{}}
def route(r):
    u=r.request.url
    if r.request.method=='POST': return r.fulfill(status=200,json={'ok':True})
    if '/workspace' in u: return r.fulfill(json=ws)
    return r.fulfill(json=legacy if 'project=' in u else {'projects':PR})
def metrics(p):
    return p.evaluate('''()=>{const v=innerWidth;const b=[...document.querySelectorAll('button,a,select,summary,input,textarea')].filter(e=>e.offsetParent);
    return {width:v,scrollW:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,controls:b.length,small:b.filter(e=>e.getBoundingClientRect().height<44).length,offscreen:b.filter(e=>e.getBoundingClientRect().right>v+1).length,
    tiny:[...document.querySelectorAll('p,small,span,dt,dd,time,li')].filter(e=>e.offsetParent&&parseFloat(getComputedStyle(e).fontSize)<13).length}}''')
with sync_playwright() as pw:
    br=pw.chromium.launch(); 
    ph=dict(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    desk=dict(viewport={'width':1366,'height':768})
    def run(name,port,opts,mock):
        c=br.new_context(**opts);p=c.new_page();errs=[]
        p.on('console',lambda m: errs.append(m.text[:150]) if m.type=='error' else None)
        if mock:p.route('**/api/command**',route)
        p.goto(f'http://localhost:{port}/command');p.wait_for_timeout(1800)
        p.screenshot(path=S+name+'.png');p.screenshot(path=S+name+'-full.png',full_page=True)
        print(name,json.dumps(metrics(p)),errs[:3]);return p,c
    for n,o in (('demo-phone',ph),('demo-desk',desk)):
        p,c=run(n,3101,o,False)
        nav=p.locator('nav[aria-label="Menu principal"] button').all_inner_texts();print('menu',nav)
        if n=='demo-phone':
            for s in nav:
                p.locator('nav[aria-label="Menu principal"] button',has_text=s).first.click();t=p.locator('main').inner_text()
                print(' ',s,'->','NAO IMPLEMENTADO' if 'ainda não implementada' in t else 'sem projeto' if len(t)<300 else f'{len(t)} chars', '| projects-default' )
            p.locator('nav[aria-label="Menu principal"] button',has_text='Projetos').click()
            for tab in p.locator('nav[aria-label="Áreas do projeto"] button').all_inner_texts():
                p.locator('nav[aria-label="Áreas do projeto"] button',has_text=tab).click();t=p.locator('main').inner_text();print(' tab',tab,'vazio' if 'Sem dados disponíveis' in t else 'conteudo')
        c.close()
    for n,o in (('op-phone',ph),('op-desk',desk)):
        p,c=run(n,3101,o,True); print(' first screen text:',p.locator('main').inner_text()[:300].replace('\n',' / ')); c.close()
    for n,o in (('pr38-phone',ph),('pr38-desk',desk)):
        p,c=run(n,3102,o,True)
        for s in ['Direção','Oportunidades','Projetos','Marketing','Decisões','Resultados']:
            p.locator('nav[aria-label="Menu principal"] button',has_text=s).first.click();p.wait_for_timeout(200)
            p.screenshot(path=S+f'{n}-{s}.png');print(' ',s,json.dumps(metrics(p)))
        c.close()
    c=br.new_context(**ph);p=c.new_page();p.goto('http://localhost:3102/command');p.wait_for_timeout(1800);p.screenshot(path=S+'pr38-nologin.png');print('pr38 sem login:',p.locator('main').inner_text()[:300].replace('\n',' / '))
    p.goto('http://localhost:3101/dashboard');p.wait_for_timeout(1500);p.screenshot(path=S+'dash-login.png')
    br.close()
