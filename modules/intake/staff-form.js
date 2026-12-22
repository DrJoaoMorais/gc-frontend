import {mountStaffIntake} from './intake-motor.js?v=20261222-urinario-face';
const root=document.getElementById('intake-root');
try {
  const bridge=window.frameElement?.gcStaffQuestionnaire;
  if(!bridge)throw Error('Abra o formulário a partir da ficha clínica.');
  await mountStaffIntake({...bridge,root});
}catch(e){root.textContent='Não foi possível abrir o formulário clínico. Volte à ficha e tente novamente.';}
