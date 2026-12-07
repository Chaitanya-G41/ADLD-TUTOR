import './shared.css';

export interface RegisterRow {
  name: string;
  /** Bits as text. "_" means not decided yet and is drawn as a dot. */
  bits: string;
  changed?: boolean;
}

interface RegisterRowsProps {
  rows: RegisterRow[];
  caption: string;
}

/** Registers drawn as rows of bits. A row that just changed says so in words, not only by colour. */
export function RegisterRows({ rows, caption }: RegisterRowsProps) {
  return (
    <div className="regs" role="group" aria-label={caption}>
      {rows.map((row) => (
        <div className={row.changed ? 'reg reg-changed' : 'reg'} key={row.name}>
          <span className="reg-name">{row.name}</span>
          <span className="reg-bits" role="img" aria-label={`${row.name}: ${row.bits.replace(/_/g, 'not yet set ').split('').join(' ')}${row.changed ? ', changed' : ''}`}>
            {row.bits.split('').map((bit, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={`bit ${bit === '1' ? 'bit-1' : bit === '0' ? 'bit-0' : 'bit-x'}${i > 0 && (row.bits.length - i) % 4 === 0 ? ' bit-gap' : ''}`}
              >
                {bit === '_' ? '\u00b7' : bit}
              </span>
            ))}
          </span>
          <span className="reg-flag">{row.changed ? 'changed' : ''}</span>
        </div>
      ))}
    </div>
  );
}
