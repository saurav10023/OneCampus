import logoImg from "../assets/logo.jpeg";

/**
 * Rounded-squircle BitAttend emblem cleanly framing the light brand artwork.
 */
const BrandLogo = ({ className = "w-9 h-9 rounded-xl", alt = "" }) => (
  <span
    className={`inline-flex items-center justify-center overflow-hidden bg-[#F7FAFD] border border-[color:var(--line)] shrink-0 ${className}`}
  >
    <img src={logoImg} alt={alt} className="w-full h-full object-cover scale-105 select-none" draggable={false} />
  </span>
);

export default BrandLogo;
