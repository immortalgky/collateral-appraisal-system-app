import logo from '@assets/logo-lh-bank.svg';
import { geometry, type Orientation } from './pageLayout';

const mm = (v: number) => (v * 96) / 25.4;

interface RunningBandsProps {
  orientation: Orientation;
  /** The page's number as the book prints it between dashes ("3"); the footer has none without it. */
  pageNumberLabel?: string;
  /** "รายงานเลขที่ : …" on the footer's left, when the report has a number. */
  reportNumber?: string;
  /** Distance from the top of the sheet to this page's top (a sheet of several pages stacks them). */
  top?: number;
  /** Distance from the sheet's left edge (a narrower page sits centred in a wider sheet). */
  left?: number;
}

/**
 * The running header (logo top-right over a rule) and footer (report number, page number) of one
 * printed page, where the book draws them (see BookChrome.cs), faint and not editable. Place it in a
 * `relative` sheet; it covers one page and takes no clicks.
 */
const RunningBands = ({
  orientation,
  pageNumberLabel,
  reportNumber,
  top = 0,
  left = 0,
}: RunningBandsProps) => {
  const g = geometry(orientation);
  return (
    <div
      aria-hidden
      data-testid="running-bands"
      className="pointer-events-none absolute opacity-40 select-none"
      style={{ top, left, width: g.w, height: g.h }}
    >
      <div
        className="absolute flex items-start justify-end border-b border-[#1f2b4d]"
        style={{ top: mm(12), left: g.mx, right: g.mx, height: mm(10.5) }}
      >
        <img src={logo} alt="" className="block w-auto" style={{ height: mm(8) }} />
      </div>
      <div
        className="absolute flex items-end justify-between border-t border-[#1f2b4d] pb-[1mm] text-[9pt] leading-[1.2] text-[#333]"
        style={{ bottom: mm(12), left: g.mx, right: g.mx, height: mm(7) }}
      >
        <span>{reportNumber ? `รายงานเลขที่ : ${reportNumber}` : null}</span>
        <span>{pageNumberLabel ? `- ${pageNumberLabel} -` : null}</span>
      </div>
    </div>
  );
};

export default RunningBands;
