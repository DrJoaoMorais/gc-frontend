import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {pilotNavigation,unifiedStaffTab} from "../modules/gestao-navegacao-piloto.js";
test("superadmin maintains all clinic and financial options, one staff tab",()=>{
  const n=pilotNavigation("super_admin");
  assert.equal(n.showClinicSelector,true);
  assert.deepEqual(n.tabs.map(t=>t.key),["clinicas","colaboradores","espacos","precos","avencas","permissoesFinanceiras"]);
});
test("director navigation is clinic scoped with no global clinic management",()=>{
  const n=pilotNavigation("clinic_director");assert.equal(n.scope,"one_clinic");assert.equal(n.showClinicSelector,false);assert.equal(n.staffEdit,true);
  assert.deepEqual(n.tabs.map(t=>t.key),["colaboradores","espacos","precos","remuneracoes","indicadores","permissoes"]);
});
test("secretariat has no prices, remuneration or permissions and directory read-only",()=>{
  const n=pilotNavigation("clinic_secretary");assert.equal(n.showClinicSelector,false);assert.equal(n.staffEdit,false);
  assert.deepEqual(n.tabs.map(t=>t.key),["colaboradores","espacos","horarios"]);
});
test("physiotherapist and unknown profile have no management",()=>{
  for (const profile of ["physiotherapist","medico","administrativo","admin","toString","__proto__",null,undefined]){
    const n=pilotNavigation(profile);assert.equal(n.showManagement,false);assert.equal(n.showClinicSelector,false);assert.deepEqual(n.tabs,[]);assert.equal(n.staffEdit,false);
  }
});
test("only superadmin in LAHS gets the pilot roster and old account list remains",()=>{
  const clinic={id:"pilot",slug:"lahs"};assert.deepEqual(unifiedStaffTab("super_admin",clinic),{label:"Colaboradores",pilotRoster:true});
  assert.deepEqual(unifiedStaffTab("super_admin",{...clinic,slug:"other"}),{label:"Colaboradores",pilotRoster:false});
  assert.deepEqual(unifiedStaffTab("administrativo",clinic),{label:"Profissionais",pilotRoster:false});
  assert.deepEqual(unifiedStaffTab("admin",clinic),{label:"Profissionais",pilotRoster:false});
  assert.equal(unifiedStaffTab("super_admin",null).pilotRoster,false);
});
test("existing Gestão module uses a single top-level staff tab, legacy actions remain",()=>{
  const source=readFileSync(new URL("../modules/gestao.js",import.meta.url),"utf8");
  assert.equal((source.match(/data-tab="profissionais"/g)||[]).length,1);
  assert.doesNotMatch(source,/data-tab="staff-pilot"/);
  assert.match(source,/Contas existentes/);
  assert.match(source,/if\(staffView==="accounts"\) renderSeccaoProfissionais/);
  assert.match(source,/else void renderStaffPilot/);
  assert.doesNotMatch(source,/pilotNavigation\(/); // preview-only; no role escalation
});
