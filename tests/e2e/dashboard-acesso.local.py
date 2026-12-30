# Ensaio local (Postgres + PostgREST + next start), sem dados reais. Preparação em docs/ops/ACESSO-COMMAND.md.
import subprocess,json,re
from concurrent.futures import ThreadPoolExecutor
import urllib.request,urllib.error
B='http://localhost:3200'
def sql(q): return subprocess.run(['psql','-h','/tmp','-p','5544','-U','postgres','-qAt','-c',q],capture_output=True,text=True).stdout.strip()
def post(p,b,h={},ip='1.1.1.1'):
    r=urllib.request.Request(B+p,json.dumps(b).encode(),{'Content-Type':'application/json','sec-fetch-site':'same-origin','x-real-ip':ip,**h})
    try: x=urllib.request.urlopen(r); return x.status,x.headers.get('set-cookie')
    except urllib.error.HTTPError as e: return e.code,None
def get(p,c=None):
    try: return urllib.request.urlopen(urllib.request.Request(B+p,headers={'cookie':c} if c else {})).status
    except urllib.error.HTTPError as e: return e.code
def ck(n,v,e): print('OK ' if v==e else 'FALHOU',n,v)
link=sql('select command_recuperar_acesso()');t=link.split('#t=')[1]
S='senha-ficticia-0001'
ck('outro site recusado',post('/api/dashboard/recuperar',{'token':t,'password':S},{'sec-fetch-site':'cross-site'})[0],403)
ck('senha curta recusada',post('/api/dashboard/recuperar',{'token':t,'password':'curta'})[0],400)
ck('token errado recusado',post('/api/dashboard/recuperar',{'token':'f'*64,'password':S})[0],410)
with ThreadPoolExecutor(2) as x: r=sorted(a[0] for a in x.map(lambda i:post('/api/dashboard/recuperar',{'token':t,'password':S},{},f'2.2.2.{i}'),range(2)))
ck('uso simultaneo: so um passa',r,[200,410])
c1=post('/api/dashboard/login',{'password':S});ck('login',c1[0],200);c1=c1[1].split(';')[0]
ck('API com sessao',get('/api/command',c1),200);ck('API sem sessao',get('/api/command'),401)
c2=post('/api/dashboard/login',{'password':S})[1].split(';')[0]
ck('sair',post('/api/dashboard/logout',{},{'cookie':c2})[0],200);ck('sessao terminada',get('/api/command',c2),401);ck('outra sessao continua',get('/api/command',c1),200)
t2=sql('select command_recuperar_acesso()').split('#t=')[1];t3=sql('select command_recuperar_acesso()').split('#t=')[1]
ck('ligacao anterior invalidada',post('/api/dashboard/recuperar',{'token':t2,'password':S+'x'})[0],410)
sql("update dashboard_recuperacoes set expira_em=now()-interval '1 second'")
ck('ligacao expirada',post('/api/dashboard/recuperar',{'token':t3,'password':S+'x'})[0],410)
t4=sql('select command_recuperar_acesso()').split('#t=')[1]
ck('nova recuperacao',post('/api/dashboard/recuperar',{'token':t4,'password':S+'x'})[0],200)
ck('sessoes antigas revogadas',get('/api/command',c1),401);ck('senha antiga morta',post('/api/dashboard/login',{'password':S},{},'3.3.3.3')[0],401)
with ThreadPoolExecutor(12) as x: r=[a[0] for a in x.map(lambda i:post('/api/dashboard/login',{'password':'errada'},{},'4.4.4.4'),range(12))]
ck('12 tentativas simultaneas: 5 avaliadas',(r.count(401),r.count(429)),(5,7))
ck('certa mas bloqueada',post('/api/dashboard/login',{'password':S+'x'},{},'4.4.4.4')[0],429)
ck('corpo invalido',post('/api/dashboard/login',{'password':{'a':1}},{},'5.5.5.5')[0],400)
ck('tokens em claro na BD',sql(f"select count(*) from dashboard_recuperacoes where token_hash='{t4}'"),'0')
for p in ['','/cockpit','/grafo','/agentes']: ck('dashboard'+p+' protegido',get('/api/dashboard'+p),401)
sql('truncate dashboard_tentativas')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch()
    for nome,vp in [('tel',{'width':390,'height':844}),('pc',{'width':1280,'height':800})]:
        g=b.new_page(viewport=vp);er=[];g.on('pageerror',lambda e:er.append(str(e)))
        g.goto(B+'/command');g.get_by_text('Esqueci a senha').wait_for();g.screenshot(path=f'/tmp/{nome}1.png')
        g.get_by_text('Esqueci a senha').click();g.get_by_text('Abrir a verificação').wait_for();g.screenshot(path=f'/tmp/{nome}2.png')
        l=sql('select command_recuperar_acesso()').split('#')[1];g.goto(B+'/command/recuperar#'+l);g.locator('#nova').wait_for()
        ck(nome+' token fora do endereco','#' in g.url,False)
        g.fill('#nova','senha-do-ecra-01');g.fill('#repetida','diferente-000001');g.click('text=Guardar senha');ck(nome+' senhas diferentes avisa',g.get_by_text('não são iguais').is_visible(),True)
        g.screenshot(path=f'/tmp/{nome}3.png')
        g.fill('#repetida','senha-do-ecra-01');g.click('text=Guardar senha');g.get_by_text('Senha guardada').wait_for();g.click('text=Entrar no Command')
        g.fill('#command-password','senha-do-ecra-01');g.click('button[type=submit]');g.get_by_role('button',name='Sair').wait_for();g.screenshot(path=f'/tmp/{nome}4.png')
        ck(nome+' sem transbordo',g.evaluate('document.documentElement.scrollWidth<=innerWidth'),True)
        g.click('text=Sair');g.locator('#command-password').wait_for();print('OK ',nome,'sair pelo ecra; erros JS:',er)
