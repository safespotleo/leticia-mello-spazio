// Gera o "Pix copia e cola" (BR Code estático do Banco Central) com valor definido.
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const campo = (id, valor) => {
  const v = String(valor);
  return `${id}${String(v.length).padStart(2, '0')}${v}`;
};

function crc16(txt) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(txt)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Ajusta a chave: telefone ganha +55; CPF/CNPJ só números; e-mail e chave aleatória ficam como estão. */
export function normalizarChave(chave) {
  const c = String(chave || '').trim();
  if (/@/.test(c) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(c)) return c;
  const d = c.replace(/\D/g, '');
  if (c.startsWith('+')) return `+${d}`;
  if (d.length === 11 && /^\d{2}9/.test(d) && !/[.-]/.test(c)) return `+55${d}`; // celular sem +55
  if (d.length === 13 && d.startsWith('55')) return `+${d}`;
  return d || c;
}

export function brCodePix({ chave, nome, cidade, valor, txid = 'SPAZIOLM' }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', normalizarChave(chave));
  const nm = semAcento(nome).toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 25) || 'RECEBEDOR';
  const cd = semAcento(cidade).toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 15) || 'BRASIL';
  const id = String(txid).replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  let p = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986');
  if (valor > 0) p += campo('54', Number(valor).toFixed(2));
  p += campo('58', 'BR') + campo('59', nm) + campo('60', cd) + campo('62', campo('05', id)) + '6304';
  return p + crc16(p);
}
