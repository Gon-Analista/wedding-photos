// Retos de fotos. La clave es también el nombre de su dibujo y lo que se guarda con la foto.
export const MISSIONS = [
  ['brindis', 'Un brindis con tu mesa'], ['pista', 'El mejor paso de baile'],
  ['selfie', 'Una selfie con los novios'], ['beso', 'Un beso robado'],
  ['gala', 'El más elegante'], ['torta', 'El corte de la torta'],
  ['ramo', 'Quién atrapa el ramo'], ['anillos', 'Los anillos de cerca'],
];
export const missionText = (key) => MISSIONS.find(([k]) => k === key)?.[1] ?? '';
