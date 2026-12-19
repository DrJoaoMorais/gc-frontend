import test from "node:test";import assert from "node:assert/strict";
import {resolveNewStaffAccess} from "../modules/gestao-piloto-acesso.js";
const a={staff_id:"synthetic",clinic_id:"pilot",clinic_name:"Liga teste",profile:"clinic_director"};
test("legacy roles never call pilot RPC",async()=>{const sb={rpc(){throw Error("unexpected call")}};for(const role of ["super_admin","admin","medico","administrativo","fisioterapeuta"])assert.equal(await resolveNewStaffAccess(sb,role),null);});
test("role lookup failure does not query pilot",async()=>{let calls=0;assert.equal(await resolveNewStaffAccess({rpc(){calls++;}},null,false),null);assert.equal(calls,0);});
test("new profile is server-resolved",async()=>{assert.equal(await resolveNewStaffAccess({rpc(name){assert.equal(name,"gc_staff_my_access");return{data:[a]}}},null),a);});
test("invalid or missing RPC response fails closed",async()=>{for(const r of [{error:{}},{data:[]},{data:[a,a]},{data:[{...a,profile:"super_admin"}]},{data:[{...a,clinic_id:null}]}])assert.equal(await resolveNewStaffAccess({rpc:()=>r},null),null);});
