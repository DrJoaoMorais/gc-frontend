from pathlib import Path
import http.server, threading, functools, json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
handler=functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(ROOT))
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/tests/fixtures/gestao-colaboradores-piloto.html"
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":1280,"height":920})
    errors=[];page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(url);page.wait_for_function("window.ready === true")
    assert page.get_by_role("button",name="Colaboradores",exact=True).count()==1
    page.locator("#gestSelClinica").select_option("pilot")
    page.get_by_role("button",name="Colaboradores",exact=True).click()
    page.get_by_text("Diretora Teste",exact=True).wait_for()
    assert page.locator(".gc-staff-table tbody tr").count()==5
    assert page.get_by_role("button",name="Profissionais",exact=True).count()==0
    page.get_by_role("button",name="Contas existentes").click()
    page.get_by_role("button",name="＋ Convidar novo profissional").wait_for()
    page.get_by_role("button",name="Equipa da Liga").click()
    page.get_by_text("Diretora Teste",exact=True).wait_for()
    print("PASS: tab integrated into existing Gestão module, pilot only; five fixture records")
    page.get_by_role("searchbox",name="Pesquisar colaboradores").fill("fisioterapeuta")
    assert page.locator(".gc-staff-table tbody tr").count()==2
    page.get_by_role("searchbox",name="Pesquisar colaboradores").fill("")
    page.get_by_role("button",name="+ Novo colaborador").click()
    page.locator('input[name=full_name]').fill("Nova Psicóloga")
    page.locator('select[name=profession]').select_option("psicologo")
    page.locator('input[name=institutional_id]').fill("Psicologa@LAHS.pt")
    page.locator('input[name=contact_email]').fill("pessoal@example.test")
    page.get_by_role("button",name="Guardar ficha").click()
    page.get_by_text("Nova Psicóloga",exact=True).wait_for()
    assert page.locator(".gc-staff-table tbody tr").count()==6
    print("PASS: search and create collaborate record")
    page.get_by_role("button",name="Editar Nova Psicóloga").click()
    page.locator('input[name=active]').uncheck()
    page.get_by_role("button",name="Guardar ficha").click()
    page.get_by_text("Inativo",exact=True).wait_for()
    page.get_by_label("Filtrar estado").select_option("inactive")
    assert page.locator(".gc-staff-table tbody tr").count()==1
    print("PASS: edit and deactivate; history not deleted")
    page.locator("#gestSelClinica").select_option("other")
    page.get_by_role("button",name="Colaboradores",exact=True).wait_for()
    assert page.get_by_role("button",name="Equipa da Liga").count()==0
    page.evaluate("window.setTestRole('administrativo')")
    page.locator("#gestSelClinica").select_option("pilot")
    assert page.get_by_role("button",name="Colaboradores",exact=True).count()==0
    writes=page.evaluate("window.mockWrites")
    assert len(writes)==2 and all(r["table"]=="gc_clinic_staff" for r in writes)
    assert not errors, errors
    print("PASS: other clinic and legacy administrative access unchanged; no legacy writes; no JS errors")
    browser.close()
server.shutdown()
