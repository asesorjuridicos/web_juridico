/* Motor de cálculo y interfaz de la calculadora de liquidación laboral. */
(function () {
const r2 = n => Math.sign(n) * Math.round((Math.abs(n) + 1e-7) * 100) / 100;
const num = (n, min = 0, max = 2) => n.toLocaleString('es-AR', {minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: true});
const pesos = n => (n < 0 ? '-' : '') + '$\u00a0' + num(Math.abs(n), 2);
const corto = n => Number.isInteger(r2(n)) ? '$\u00a0' + num(r2(n)) : pesos(r2(n));
const pl = (n, uno, varios) => num(n) + ' ' + (n === 1 ? uno : varios);

function leerMonto(t) {
  t = String(t).replace(/[\s\u00a0$]/g, '');
  if (!t) return null;
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{0,2})?$/.test(t)) return NaN;
  return Number(t.replace(/\./g, '').replace(',', '.'));
}
function leerNumero(t) {
  t = String(t).replace(/[\s\u00a0%]/g, '');
  if (!t) return null;
  return /^\d+([.,]\d*)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
}

const F = (a, m, d) => new Date(Date.UTC(a, m - 1, d));
const leerFecha = t => {
  const x = /^(\d{4})-(\d\d)-(\d\d)$/.exec(t);
  if (!x || +x[1] < 1940 || +x[1] > 2100) return null;
  return F(+x[1], +x[2], +x[3]);
};
const A = f => f.getUTCFullYear(), M = f => f.getUTCMonth() + 1, D = f => f.getUTCDate();
const ultimoDia = (a, m) => D(new Date(Date.UTC(a, m, 0)));
const dias = (a, b) => Math.round((b - a) / 864e5);
const fecha = f => String(D(f)).padStart(2, '0') + '/' + String(M(f)).padStart(2, '0') + '/' + A(f);

function antiguedad(i, e) {
  const suma = n => { const t = A(i) * 12 + M(i) - 1 + n, a = Math.floor(t / 12), m = t % 12 + 1; return F(a, m, Math.min(D(i), ultimoDia(a, m))); };
  let n = (A(e) - A(i)) * 12 + M(e) - M(i);
  if (suma(n) > e) n--;
  return {a: Math.floor(n / 12), m: n % 12, d: dias(suma(n), e), meses: n};
}
const supera = (t, a) => t.a > a || (t.a === a && (t.m > 0 || t.d > 0));
const textoAnt = t => pl(t.a, 'año', 'años') + ', ' + pl(t.m, 'mes', 'meses') + ' y ' + pl(t.d, 'día', 'días');
const DEROG = F(2024, 7, 9), L27802 = F(2026, 3, 6);

function calcular(d, inc = {}) {
  const {tipo, i, e, mr, preavisado, prueba} = d, s = d.sueldo ?? mr;
  const filas = [], avisos = [];
  const pone = (sec, id, n, art, v, c, o = {}) => {
    const f = {sec, id, n, art, c, v: r2(v), ...o};
    f.si = !f.no && (inc[id] ?? !o.apagado);
    filas.push(f);
    return f.si ? f.v : 0;
  };

  const ant = antiguedad(i, e);
  const fraccion = ant.m > 3 || (ant.m === 3 && ant.d > 0);
  const anios = Math.max(1, ant.a + (fraccion ? 1 : 0));
  const mismoMes = A(i) === A(e) && M(i) === M(e);
  const finMes = D(e) === ultimoDia(A(e), M(e));
  const mesCompleto = finMes && (!mismoMes || D(i) === 1);
  const hasta = (M(e) === 2 && mesCompleto) ? 30 : Math.min(30, D(e));
  const trab = mismoMes ? Math.max(1, hasta - Math.min(30, D(i)) + 1) : hasta;
  const integ = finMes ? 0 : 30 - Math.min(30, D(e));
  const ene1 = F(A(e), 1, 1), diasAnio = dias(i > ene1 ? i : ene1, e) + 1;

  const conInd = ['sin', 'ind', 'fm'].includes(tipo);
  const noInd = !conInd ? 'No corresponde en ' + (tipo === 'ren' ? 'la renuncia (art. 240)' : 'el despido con causa (art. 242)')
    : prueba ? 'No corresponde en período de prueba (art. 92 bis)' : '';
  let base = mr, notaTope = '';
  if (d.tope && d.cct > 0) {
    const t = 3 * d.cct, piso = r2(.67 * mr);
    base = Math.max(Math.min(mr, t), piso);
    notaTope = `Tope: 3 × ${corto(d.cct)} = ${corto(t)}. Piso: 67 % de ${corto(mr)} = ${corto(piso)}. ` +
      (mr <= t ? 'El tope no reduce la base' : piso > t ? 'Se aplicó el piso del 67 %' : 'Se aplicó el tope') + `: base ${corto(base)}.`;
  } else if (d.tope) avisos.push('Falta el promedio del convenio: el tope no se aplicó.');

  const vAnt = pone('ind', 'ant', 'Indemnización por antigüedad' + (tipo === 'fm' ? ' (50 %)' : ''), tipo === 'fm' ? 'Arts. 247 y 245' : tipo === 'ind' ? 'Arts. 246 y 245' : 'Art. 245',
    base * anios * (tipo === 'fm' ? .5 : 1), `${corto(base)} × ${pl(anios, 'año', 'años')}${tipo === 'fm' ? ' × 50 %' : ''}`, {no: noInd, nota: notaTope});
  const mPre = supera(ant, 5) ? 2 : 1;
  const noPre = noInd || (preavisado ? 'El preaviso fue otorgado y trabajado' : '');
  const vPre = pone('ind', 'pre', 'Preaviso sustitutivo', 'Arts. 231 y 232', s * mPre,
    `${corto(s)} × ${pl(mPre, 'mes', 'meses')} (antigüedad ${mPre === 2 ? 'superior a' : 'de hasta'} 5 años)`, {no: noPre});
  const noInt = noPre || (integ === 0 ? (finMes ? 'El egreso es el último día del mes' : 'No quedan treintaavos del mes por integrar') : '');
  const vInt = pone('ind', 'int', 'Integración del mes de despido', 'Art. 233', s / 30 * integ, `${corto(s)} ÷ 30 × ${pl(integ, 'día', 'días')}`, {no: noInt});
  pone('ind', 'sacPre', 'SAC sobre preaviso', 'Arts. 121 y 232', vPre / 12, `${corto(r2(s * mPre))} ÷ 12`, {no: noPre || (vPre ? '' : 'El preaviso no está incluido'), apagado: true, ev: true});
  pone('ind', 'sacInt', 'SAC sobre integración', 'Arts. 121 y 233', vInt / 12, `${corto(r2(s / 30 * integ))} ÷ 12`, {no: noInt || (vInt ? '' : 'La integración no está incluida'), apagado: true, ev: true});

  pone('liq', 'dt', 'Días trabajados del mes de egreso', 'Arts. 103 y 126', s / 30 * trab, `${corto(s)} ÷ 30 × ${pl(trab, 'día', 'días')}`,
    {nota: M(e) === 2 && mesCompleto ? 'Febrero trabajado completo: se liquida el sueldo entero (30/30).' : ''});
  const m1 = M(e) <= 6 ? 1 : 7, iniSem = F(A(e), m1, 1);
  let llenos, parcial = 0;
  if (i <= iniSem) llenos = M(e) - m1;
  else if (mismoMes) llenos = 0;
  else { llenos = M(e) - M(i) - 1; if (D(i) === 1) llenos++; else parcial = 30 - Math.min(30, D(i)) + 1; }
  const trabSac = (M(e) === 2 && mesCompleto) ? 30 : trab;
  const dev = llenos * s + s / 30 * (parcial + trabSac);
  const partes = [llenos ? `${pl(llenos, 'mes', 'meses')} × ${corto(s)}` : '', parcial ? `${corto(s)} ÷ 30 × ${pl(parcial, 'día', 'días')} del mes de ingreso` : '', `${corto(s)} ÷ 30 × ${pl(trabSac, 'día', 'días')}`].filter(Boolean);
  pone('liq', 'sac', 'SAC proporcional', 'Art. 123', dev / 12, `(${partes.join(' + ')}) ÷ 12 = ${corto(dev)} ÷ 12`);
  const a31 = antiguedad(i, F(A(e), 12, 31));
  const dv = supera(a31, 20) ? 35 : supera(a31, 10) ? 28 : supera(a31, 5) ? 21 : 14;
  const prop = dv * diasAnio / 365, goz = d.gozados || 0, netos = Math.max(0, prop - goz);
  if (goz > prop) avisos.push(`Los días gozados (${num(goz)}) superan los proporcionales (${num(prop)}): las vacaciones quedan en cero. Si corresponde descontar la diferencia, cargala en Descuentos.`);
  const vVac = pone('liq', 'vac', 'Vacaciones proporcionales', 'Arts. 150, 155 y 156', netos * s / 25,
    `${goz ? '[' : ''}(${dv} días × ${diasAnio} ÷ 365)${goz ? ` − ${pl(goz, 'día gozado', 'días gozados')}]` : ''} × (${corto(s)} ÷ 25) = ${num(netos, 2, 4)} días × ${corto(s / 25)}`);
  pone('liq', 'sacVac', 'SAC sobre vacaciones', 'Arts. 121 y 156', vVac / 12, `${corto(r2(netos * s / 25))} ÷ 12`, {no: vVac ? '' : 'No hay vacaciones incluidas', apagado: true, ev: true});

  const noD = i >= DEROG ? 'Deshabilitado: el ingreso no es anterior al 9/7/2024' : '';
  const q = {apagado: true};
  const dv8 = d.deveng ?? (d.mesesSR || 0) * (d.remReal || 0), min8 = 3 * mr;
  pone('der', 'a8', 'Relación no registrada', 'Art. 8 Ley 24.013', Math.max(.25 * dv8, min8),
    (d.deveng != null ? `25 % de ${corto(dv8)} (devengado actualizado)` : `25 % × ${pl(d.mesesSR || 0, 'mes', 'meses')} × ${corto(d.remReal || 0)}`) + ` = ${corto(.25 * dv8)}` + (.25 * dv8 < min8 ? `; se aplica el mínimo de 3 × ${corto(mr)}` : `; supera el mínimo de ${corto(min8)}`),
    {...q, no: noD || (dv8 > 0 ? '' : 'Cargá meses sin registrar y remuneración real, o el devengado')});
  const reg = d.ingReg && d.ingReg > i ? antiguedad(i, d.ingReg) : null, mReg = reg ? reg.meses + Math.min(reg.d, 30) / 30 : 0;
  pone('der', 'a9', 'Fecha de ingreso registrada posterior a la real', 'Art. 9 Ley 24.013', .25 * mReg * s,
    reg ? `25 % × ${reg.d ? `(${pl(reg.meses, 'mes', 'meses')} + ${reg.d}/30)` : pl(reg.meses, 'mes', 'meses')} × ${corto(s)}` : '', {...q, no: noD || (reg ? '' : 'Cargá la fecha de ingreso registrada')});
  pone('der', 'a10', 'Remuneración mal registrada', 'Art. 10 Ley 24.013', .25 * (d.mesesMal || 0) * (d.dif || 0),
    `25 % × ${pl(d.mesesMal || 0, 'mes', 'meses')} × ${corto(d.dif || 0)}`, {...q, no: noD || (d.mesesMal > 0 && d.dif > 0 ? '' : 'Cargá los meses y la diferencia mensual')});
  const b3 = r2(vAnt + vPre + vInt), cta3 = `${corto(vAnt)} + ${corto(vPre)} + ${corto(vInt)}`;
  const noB = noD || (tipo !== 'sin' && tipo !== 'ind' ? 'Solo en despido sin causa o indirecto' : b3 ? '' : noInd || 'No hay rubros indemnizatorios incluidos');
  pone('der', 'a15', 'Duplicación por empleo no registrado', 'Art. 15 Ley 24.013', b3, `Antigüedad + preaviso + integración: ${cta3}`, {...q, no: noB});
  const noR1 = noD || (tipo !== 'sin' && tipo !== 'ind' ? 'Solo en despido sin causa o indirecto' : vAnt ? '' : noInd || 'No hay indemnización por antigüedad incluida');
  pone('der', 'r1', 'Duplicación por falta de registro', 'Art. 1 Ley 25.323', vAnt, `Indemnización por antigüedad: ${corto(vAnt)}`, {...q, no: noR1});
  pone('der', 'r2', 'Incremento por falta de pago', 'Art. 2 Ley 25.323', b3 / 2, `50 % × (${cta3})`, {...q, no: noB});
  pone('der', 'a80', 'Multa por certificados de trabajo', 'Art. 80 LCT (sanción de la Ley 25.345)', 3 * mr, `3 × ${corto(mr)}`,
    {...q, no: noD, nota: 'El art. 80 vigente (Ley 27.802) fija 45 días hábiles para entregar los certificados y no reproduce esa sanción.'});
  const on = id => filas.find(f => f.id === id).si;
  if (on('a15') && on('r1')) avisos.push('Tildaste el art. 15 de la Ley 24.013 y el art. 1 de la Ley 25.323: verificá si son compatibles.');
  if (on('a8') && (on('a9') || on('a10'))) avisos.push('Tildaste el art. 8 junto con el 9 o el 10 de la Ley 24.013: verificá que no se superpongan por el mismo período.');

  const suma = g => r2(filas.filter(f => f.si && g(f)).reduce((t, f) => t + f.v, 0));
  const basico = suma(f => f.sec !== 'der' && !f.ev), conEv = suma(f => f.sec !== 'der'), derog = suma(f => f.sec === 'der');
  const vO = pone('aju', 'otros', 'Otros rubros / multas', 'Carga manual', d.otros || 0, 'Monto cargado', {no: d.otros ? '' : 'Sin monto cargado'});
  const vD = pone('aju', 'desc', 'Descuentos / adelantos', 'Carga manual', -(d.desc || 0), 'Monto cargado, resta', {no: d.desc ? '' : 'Sin monto cargado'});
  const bInt = r2(conEv + derog + vO + vD);
  const vI = pone('aju', 'inte', 'Intereses / actualización', 'Porcentaje cargado', Math.max(0, bInt) * (d.interes || 0) / 100, `${corto(Math.max(0, bInt))} × ${num(d.interes || 0, 0, 4)} %`, {no: d.interes ? '' : 'Sin porcentaje cargado'});

  if (i < DEROG && e >= DEROG && filas.some(f => f.sec === 'der' && f.si)) avisos.push('Rubros derogados: el ingreso es anterior y el egreso posterior al 9/7/2024. Su aplicación temporal es controvertida.');
  if (e < DEROG) avisos.push('El egreso es anterior al 9/7/2024: verificá el texto de la LCT previo a la Ley 27.742.');
  else if (e < L27802) avisos.push('El egreso es anterior a la publicación de la Ley 27.802 (B.O. 6/3/2026): verificá el texto de la LCT vigente en esa fecha.');
  if (prueba && (ant.meses > 6 || (ant.meses === 6 && ant.d > 0))) avisos.push('La antigüedad supera los 6 meses: verificá si el período de prueba pudo extenderse por convenio (art. 92 bis).');
  if (d.smvm && s < d.smvm) avisos.push(`El sueldo cargado (${corto(s)}) es menor que el SMVM de referencia (${corto(d.smvm)}). Verificá la jornada y el SMVM vigente a la fecha de egreso.`);
  return {ant, anios, base, filas, avisos, basico, conEv, derog, ajustes: r2(vO + vD), intereses: vI, total: r2(bInt + vI), s};
}

window.CalculadoraLaboral = {calcular, leerFecha, pesos};

const $ = id => document.getElementById(id);
if (!$('form')) return;

const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const campos = [...document.querySelectorAll('#form input,#form select')];
const SECC = [['ind', 'Indemnizatorios'], ['liq', 'Liquidación final'], ['der', 'Rubros derogados'], ['aju', 'Ajustes']];
const LEY = 'Derogado por la Ley 27.742 desde el 9/7/2024; aplicación temporal controvertida.';
const EJ = {tipo: 'sin', ingreso: '2022-01-01', egreso: '2026-10-15', mrmnh: '1.000.000', gozados: '0', smvm: '406.400'};
const AYUDA = {
  sin: '',
  ind: 'El art. 246 remite a los arts. 232, 233 y 245.',
  fm: 'El art. 247 reduce a la mitad la indemnización del art. 245. El preaviso sustitutivo y la integración del mes de despido se incluyen, salvo que el preaviso haya sido otorgado y trabajado.',
  con: 'Solo corresponde la liquidación final.',
  ren: 'Solo corresponde la liquidación final.'
};
let inc = {}, esEjemplo = true, R = null, datos = null;

function poner(v) {
  for (const c of campos) if (c.type === 'checkbox') c.checked = !!v[c.id]; else c.value = v[c.id] ?? (c.id === 'tipo' ? 'sin' : '');
}

function leer() {
  const d = {}, err = {};
  for (const c of campos) {
    if (c.type === 'checkbox') d[c.id] = c.checked;
    else if ('m' in c.dataset || 'n' in c.dataset) {
      const x = ('m' in c.dataset ? leerMonto : leerNumero)(c.value);
      if (Number.isNaN(x)) err[c.id] = 'm' in c.dataset ? 'Escribilo como 1.500.000 o 1.500.000,50.' : 'Escribí un número, por ejemplo 7 o 7,5.';
      d[c.id] = x;
    } else d[c.id] = c.type === 'date' ? leerFecha(c.value) : c.value;
  }
  d.i = d.ingreso; d.e = d.egreso; d.mr = d.mrmnh;
  if (d.sueldo === 0) err.sueldo = 'Tiene que ser mayor que cero, o quedar vacío.';
  if (d.mr === 0) err.mrmnh = 'Tiene que ser mayor que cero.';
  for (const f of ['ingreso', 'egreso', 'ingReg']) if (!d[f] && ($(f).value || $(f).validity.badInput)) err[f] = 'Revisá la fecha.';
  if (d.i && d.e && d.e < d.i) err.egreso = 'El egreso no puede ser anterior al ingreso.';
  const sinDer = !!d.i && d.i >= DEROG;
  for (const c of document.querySelectorAll('[data-d]')) { c.disabled = sinDer; if (sinDer) { delete err[c.id]; d[c.id] = null; } }
  $('derogNo').textContent = sinDer ? 'Deshabilitados: el ingreso no es anterior al 9/7/2024.' : '';
  if (!sinDer && d.ingReg && d.i && d.ingReg <= d.i) err.ingReg = 'Tiene que ser posterior a la fecha real de ingreso.';
  if (!sinDer && d.ingReg && d.e && d.ingReg > d.e) err.ingReg = 'No puede ser posterior al egreso.';
  for (const c of campos) { const p = $('e-' + c.id); if (p) { p.textContent = err[c.id] || ''; c.setAttribute('aria-invalid', !!err[c.id]); } }
  for (const det of document.querySelectorAll('details.opcional')) {
    if (det.querySelector('[aria-invalid=true]')) det.open = true;
  }
  d.falta = Object.keys(err).length ? 'Revisá los campos marcados en rojo para ver el resultado.'
    : !d.i || !d.e || !d.mr ? 'Cargá las fechas de ingreso y egreso y la mejor remuneración para ver el resultado.' : '';
  return d;
}

function fila(f) {
  const marca = f.ev ? '<small class="marca">Eventual: sujeto a procedencia según el criterio aplicable</small>' : '';
  return `<tr class="${f.no ? 'no' : f.si ? '' : 'off'}"><td><input type="checkbox" id="r-${f.id}" data-r="${f.id}" ${f.si ? 'checked' : ''} ${f.no ? 'disabled' : ''}></td>
<td><label for="r-${f.id}">${esc(f.n)}</label><small>${esc(f.art)}</small><small>${esc(f.no || f.c)}</small>${f.nota && (!f.no) ? `<small>${esc(f.nota)}</small>` : ''}${marca}</td><td>${f.no ? '—' : pesos(f.v)}</td></tr>`;
}

const sumas = () => [
  ['Subtotal de la liquidación básica', R.basico],
  ['Subtotal con rubros eventuales', R.conEv],
  ...(R.derog ? [['Rubros derogados', R.derog]] : []),
  ...(R.ajustes ? [['Ajustes', R.ajustes]] : []),
  ...(R.intereses ? [['Intereses / actualización', R.intereses]] : [])
];

function dibujar() {
  datos = leer();
  $('ejemplo').hidden = !esEjemplo;
  $('ayudaTipo').textContent = AYUDA[datos.tipo];
  $('cct').disabled = !datos.tope;
  R = datos.falta ? null : calcular(datos, inc);
  $('acciones').hidden = !R;
  $('barraTotal').textContent = R ? pesos(R.total) : '—';
  if (!R) { $('cuerpo').innerHTML = `<p class="aviso">${datos.falta}</p>`; $('impresion').textContent = ''; return; }
  const foco = document.activeElement?.dataset?.r;
  const verDer = $('derog').open || R.filas.some(f => f.sec === 'der' && f.si);
  const verAju = R.filas.some(f => f.sec === 'aju' && f.si);
  $('cuerpo').innerHTML = `<div class="datos-ant"><div><span>Antigüedad, del ${fecha(datos.i)} al ${fecha(datos.e)}</span><b>${textoAnt(R.ant)}</b></div><div><span>Años computables del art. 245</span><b>${R.anios}</b></div></div>`
    + R.avisos.map(a => `<p class="aviso">${esc(a)}</p>`).join('')
    + SECC.map(([k, t]) => {
      const fs = R.filas.filter(f => f.sec === k), vacia = fs.some(f => f.si) ? '' : ' class="vacia"';
      if (k === 'der' && !verDer) return '';
      if (k === 'aju' && !verAju) return '';
      return `<div${vacia}><h3>${t}</h3>${k === 'der' ? `<p class="leyenda">${LEY}</p>` : ''}<table><tbody>${fs.map(fila).join('')}</tbody></table></div>`;
    }).join('')
    + `<dl class="sumas">${sumas().map(([a, b]) => `<div><dt>${a}</dt><dd>${pesos(b)}</dd></div>`).join('')}</dl><div class="total"><span>TOTAL</span><b>${pesos(R.total)}</b></div>`;
  if (foco) $('r-' + foco)?.focus();
  $('impresion').innerHTML = usados().map(esc).join('<br>');
}

function usados() {
  const l = ['Extinción: ' + $('tipo').selectedOptions[0].text, `Ingreso: ${fecha(datos.i)}. Egreso: ${fecha(datos.e)}.`, `MRMNH: ${pesos(datos.mr)}. Sueldo para la liquidación: ${pesos(R.s)}.`];
  if (datos.preavisado) l.push('Preaviso otorgado y trabajado.');
  if (datos.prueba) l.push('En período de prueba.');
  if (datos.gozados) l.push('Vacaciones del año ya gozadas: ' + pl(datos.gozados, 'día', 'días') + '.');
  if (datos.tope && datos.cct) l.push('Promedio del convenio: ' + pesos(datos.cct) + '.');
  return l;
}

function informe() {
  const l = [{k: 'h', t: 'Liquidación laboral'}, ...usados().map(t => ({k: 's', t})), {k: 's', t: `Antigüedad: ${textoAnt(R.ant)}. Años computables del art. 245: ${R.anios}.`}];
  for (const [k, t] of SECC) {
    const fs = R.filas.filter(f => f.sec === k && f.si);
    if (!fs.length) continue;
    l.push({k: 'h', t});
    if (k === 'der') l.push({k: 's', t: LEY});
    for (const f of fs) { l.push({k: 'b', t: f.n + (f.ev ? ' (eventual)' : ''), v: pesos(f.v)}, {k: 's', t: f.art + ': ' + f.c}); if (f.nota) l.push({k: 's', t: f.nota}); }
  }
  l.push({k: 'h', t: 'Totales'}, ...sumas().map(([t, v]) => ({k: 'n', t, v: pesos(v)})), {k: 'b', t: 'TOTAL', v: pesos(R.total)});
  if (R.avisos.length) l.push({k: 'h', t: 'Avisos'}, ...R.avisos.map(t => ({k: 's', t})));
  l.push({k: 's', t: ''}, {k: 's', t: document.querySelector('.nota').textContent});
  return l;
}
const resumen = () => informe().map(x => (x.k === 'h' ? '\n' + x.t.toUpperCase() : x.k === 's' && x.t ? '  ' + x.t : x.t) + (x.v ? ': ' + x.v : '')).join('\n').replace(/\u00a0/g, ' ').trim();

function pdf() {
  const cx = document.createElement('canvas').getContext('2d'), W = 595, MG = 50;
  const ancho = (t, f, z) => (cx.font = `${f === 'F2' ? 'bold ' : ''}100px Helvetica,Arial`, cx.measureText(t).width * z / 100);
  const lim = t => t.replace(/\u00a0/g, ' ').replace(/[−–—]/g, '-').replace(/[^\x20-\xff]/g, '?');
  const pags = [[]]; let y = 790;
  const linea = (t, x, f, z) => pags.at(-1).push(`BT /${f} ${z} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${t.replace(/[\\()]/g, '\\$&')}) Tj ET`);
  for (const o of informe()) {
    const f = o.k === 'h' || o.k === 'b' ? 'F2' : 'F1', z = o.k === 'h' ? 13 : o.k === 's' ? 9 : 10.5, v = o.v && lim(o.v);
    const max = W - 2 * MG - (v ? ancho(v, f, z) + 14 : 0), ls = [''];
    for (const p of lim(o.t).split(' ')) { const u = (ls.at(-1) + ' ' + p).trim(); if (ancho(u, f, z) > max && ls.at(-1)) ls.push(p); else ls[ls.length - 1] = u; }
    y -= o.k === 'h' ? 12 : o.k === 'b' ? 5 : 0;
    if (y - z * 1.4 * ls.length - (o.k === 's' ? 0 : 26) < 45) { pags.push([]); y = 790; }
    ls.forEach((t, n) => { y -= z * 1.4; linea(t, MG, f, z); if (v && !n) linea(v, W - MG - ancho(v, f, z), f, z); });
  }
  const ob = ['<</Type/Catalog/Pages 2 0 R>>', '', ...['', '-Bold'].map(b => `<</Type/Font/Subtype/Type1/BaseFont/Helvetica${b}/Encoding/WinAnsiEncoding>>`)];
  const kids = pags.map(p => { const s = p.join('\n'); ob.push(`<</Length ${s.length}>>\nstream\n${s}\nendstream`); return ob.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${ob.length} 0 R>>`) + ' 0 R'; });
  ob[1] = `<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`;
  let s = '%PDF-1.4\n'; const pos = ob.map((o, n) => { const p = s.length; s += `${n + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const x = s.length;
  s += `xref\n0 ${ob.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${ob.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return Uint8Array.from(s, c => c.charCodeAt());
}

const decir = t => { $('msj').textContent = t; };
async function copiar() {
  const t = resumen();
  try { await navigator.clipboard.writeText(t); decir('Resumen copiado.'); }
  catch {
    const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    a.remove(); decir(ok ? 'Resumen copiado.' : 'El navegador no permitió copiar. Seleccioná el resultado y copialo a mano.');
  }
}

function imprimir() {
  try { window.print(); }
  catch {
    const blob = new Blob([pdf()], {type: 'application/pdf'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'liquidacion-laboral.pdf';
    a.click();
    URL.revokeObjectURL(a.href);
    decir('PDF descargado. Abrilo para imprimirlo.');
  }
}

const cambio = () => { decir(''); dibujar(); };
$('form').addEventListener('submit', ev => ev.preventDefault());
$('form').addEventListener('input', ev => { if (['ingreso', 'egreso', 'mrmnh'].includes(ev.target.id)) esEjemplo = false; cambio(); });
$('form').addEventListener('change', ev => {
  const c = ev.target;
  if ('m' in c.dataset) { const x = leerMonto(c.value); if (x != null && !Number.isNaN(x)) c.value = Number.isInteger(x) ? num(x) : num(x, 2); }
  cambio();
});
$('derog').addEventListener('toggle', cambio);
$('cuerpo').addEventListener('change', ev => { const k = ev.target.dataset.r; if (k) { inc[k] = ev.target.checked; cambio(); } });
$('limpiar').addEventListener('click', () => { poner({gozados: '0', smvm: '406.400'}); inc = {}; esEjemplo = false; $('derog').open = false; document.querySelectorAll('details.opcional').forEach(d => { d.open = false; }); cambio(); $('tipo').focus(); });
$('cargarEj').addEventListener('click', () => { poner(EJ); inc = {}; esEjemplo = true; $('derog').open = false; document.querySelectorAll('details.opcional').forEach(d => { d.open = false; }); cambio(); });
$('copiar').addEventListener('click', copiar);
$('imprimir').addEventListener('click', imprimir);
$('irRes').addEventListener('click', () => $('res').scrollIntoView());

poner(EJ);
dibujar();
})();
