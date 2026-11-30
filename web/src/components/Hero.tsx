import { LINKEDIN, profile } from '../data/profile';
import { useCountUp } from '../lib/motion';

const KEYS = [['1', '2', '3'], ['4', '5', '6'], ['CANC', 'CORR', 'ENTRA']] as const;

function PosTerminal() {
  return (
    <svg className="term" viewBox="0 0 390 250" aria-hidden="true">
      <defs>
        <clipPath id="term-body"><rect x="15" y="0" width="360" height="320" rx="36" /></clipPath>
      </defs>
      <rect x="15" y="0" width="360" height="320" rx="36" fill="var(--term)" />
      <g clipPath="url(#term-body)">
        <rect x="330" y="0" width="60" height="320" fill="#000" opacity=".22" />
        <rect x="15" y="0" width="360" height="5" fill="#fff" opacity=".12" />
      </g>
      <rect x="72" y="16" width="246" height="14" rx="7" fill="#0b0c0d" />
      <rect x="44" y="46" width="302" height="108" rx="16" fill="#0b0c0d" />
      <rect x="54" y="56" width="282" height="88" rx="9" fill="#17191c" />
      <g className="scr-wait">
        <text x="72" y="86" fill="#9a9ea6" fontFamily="'Geist Mono',monospace" fontSize="15">TRANSAÇÃO 0100 · ENVIANDO</text>
        <text x="72" y="126" fill="#eceae6" fontFamily="Geist,sans-serif" fontWeight="700" fontSize="32">PROCESSANDO</text>
        <g fill="#ff4f00">
          <circle className="dot1" cx="284" cy="116" r="4" />
          <circle className="dot2" cx="298" cy="116" r="4" />
          <circle className="dot3" cx="312" cy="116" r="4" />
        </g>
      </g>
      <g className="scr-ok">
        <text x="72" y="86" fill="#9a9ea6" fontFamily="'Geist Mono',monospace" fontSize="15">TRANSAÇÃO 0110 · RESP 00</text>
        <text x="72" y="126" fill="#ff4f00" fontFamily="Geist,sans-serif" fontWeight="700" fontSize="32">APROVADO</text>
        <circle cx="300" cy="113" r="16" fill="none" stroke="#ff4f00" strokeWidth="3" />
        <path className="check" d="M292 113l6 6 10-11" fill="none" stroke="#ff4f00" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g fontFamily="Geist,sans-serif" fontWeight="600" textAnchor="middle">
        {KEYS.flatMap((row, j) =>
          row.map((k, i) => {
            const x = 60 + i * 93;
            const y = 170 + j * 42;
            const enter = k === 'ENTRA';
            return (
              <g key={k}>
                <rect x={x} y={y} width="84" height="32" rx="10" fill={enter ? '#ff4f00' : 'var(--key)'} />
                <text x={x + 42} y={y + 22} fill={enter ? '#0e0f11' : '#d4d6da'} fontSize={k.length > 1 ? 14 : 17}>{k}</text>
              </g>
            );
          }),
        )}
      </g>
    </svg>
  );
}

function Receipt() {
  return (
    <div className="receipt">
      <div className="rh">COMPROVANTE DE PERFIL<br />NOV/2026 · VIA RECRUTADOR</div>
      {profile.receipt.map(([k, v]) => (
        <p key={k}><span>{k}</span><i /><b>{v}</b></p>
      ))}
      <div className="ok">APROVADO</div>
      <div className="bc" />
    </div>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  const { ref, display } = useCountUp(value);
  return (
    <div>
      <strong ref={ref} aria-label={value}>{display}</strong>
      <span>{label}</span>
    </div>
  );
}

export function Hero() {
  return (
    <header className="band hero">
      <div className="wrap">
        <div className="ht">
          <h1>{profile.name}</h1>
          <p className="role">{profile.role}</p>
          <p className="pitch">{profile.pitch}</p>
          <span className="status"><i />{profile.status}</span>
        </div>
        <div className="pos" aria-hidden="true">
          <Receipt />
          <PosTerminal />
        </div>
        <div className="hc">
          <div className="btns">
            <a className="btn p" href={LINKEDIN} target="_blank" rel="noopener">Falar no LinkedIn</a>
            <a className="btn" href="#simulador">Testar o simulador</a>
          </div>
          <div className="facts">
            {profile.facts.map((f) => <Fact key={f.value} value={f.value} label={f.label} />)}
          </div>
        </div>
      </div>
    </header>
  );
}
