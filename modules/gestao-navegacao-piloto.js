/* Navigation contract for NEW, not-yet-provisioned operational profiles.
 * This module is presentation only: it does not grant authorization or
 * change existing account roles, G.role, session, MFA, or any database RLS.
 * Do not pass client-selected profile values to an authorization decision.
 */
const sections = Object.freeze({
  clinicas: "Clínicas",
  colaboradores: "Colaboradores",
  espacos: "Espaços e gabinetes",
  horarios: "Horários",
  precos: "Tarifários",
  avencas: "Avenças",
  remuneracoes: "Remunerações",
  indicadores: "Indicadores",
  permissoes: "Permissões",
  permissoesFinanceiras: "Permissões financeiras",
});
const PROFILES = Object.freeze({
  super_admin: Object.freeze({scope:"all_authorized", label:"Superadministrador", tabs:Object.freeze(["clinicas","colaboradores","espacos","precos","avencas","permissoesFinanceiras"]), staffEdit:true}),
  clinic_director: Object.freeze({scope:"one_clinic",label:"Diretora da clínica",tabs:Object.freeze(["colaboradores","espacos","precos","remuneracoes","indicadores","permissoes"]),staffEdit:true}),
  clinic_secretary: Object.freeze({scope:"one_clinic",label:"Administrativa",tabs:Object.freeze(["colaboradores","espacos","horarios"]),staffEdit:false}),
  physiotherapist: Object.freeze({scope:"one_clinic",label:"Fisioterapeuta",tabs:Object.freeze([]),staffEdit:false}),
});
export function pilotNavigation(profile) {
  const definition=Object.hasOwn(PROFILES,profile)?PROFILES[profile]:null;
  if(!definition)return {scope:null,label:"Perfil não autorizado",tabs:[],staffEdit:false,showManagement:false,showClinicSelector:false};
  return {scope:definition.scope,label:definition.label,tabs:definition.tabs.map(key=>({key,label:sections[key]})),staffEdit:definition.staffEdit,showManagement:definition.tabs.length>0,showClinicSelector:definition.scope==="all_authorized"};
}
/* Existing GC views are unaffected by any preview profile selection. */
export function unifiedStaffTab(role, clinic) {
  const superAdmin=role==="super_admin";
  return {label:superAdmin?"Colaboradores":"Profissionais",pilotRoster:superAdmin&&clinic?.slug==="lahs"&&!!clinic.id};
}
