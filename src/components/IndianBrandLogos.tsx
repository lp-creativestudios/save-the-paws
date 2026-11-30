import React from 'react';

export const BrandLogoMark: React.FC<{ brandName: string }> = ({ brandName }) => {
  switch (brandName) {
    case 'Royal Canin':
      return (
        <svg width="168" height="44" viewBox="0 0 168 44" role="img" aria-label="Royal Canin" className="h-9 w-auto">
          <path d="M10 18L13 10L19 15L23 8L27 15L33 10L36 18Z" fill="#F23844" />
          <rect x="10" y="20" width="26" height="2.5" rx="1" fill="#F23844" />
          <text x="44" y="23" fill="#F23844" fontFamily="Georgia, serif" fontWeight="700" fontSize="15" letterSpacing="1.2">
            ROYAL CANIN
          </text>
          <rect x="44" y="27" width="114" height="1.5" fill="#D4AF37" opacity="0.55" />
        </svg>
      );

    case 'Pedigree':
      return (
        <svg width="146" height="44" viewBox="0 0 146 44" role="img" aria-label="Pedigree" className="h-9 w-auto">
          <path d="M8 10H138L131 32H15L8 10Z" fill="#FDB913" />
          <path d="M12 13H134L129 29H17L12 13Z" stroke="#1E3A8A" strokeWidth="1.5" fill="none" />
          <text x="73" y="25.5" textAnchor="middle" fill="#1E3A8A" fontFamily="system-ui, sans-serif" fontWeight="900" fontStyle="italic" fontSize="16" letterSpacing="0.5">
            Pedigree
          </text>
        </svg>
      );

    case 'Whiskas':
      return (
        <svg width="148" height="44" viewBox="0 0 148 44" role="img" aria-label="Whiskas" className="h-9 w-auto">
          <path d="M12 14L15 8L20 13H26L31 8L34 14C36 18 35 28 23 30C11 28 10 18 12 14Z" fill="#B54DA6" />
          <circle cx="19" cy="19" r="1.4" fill="#FFF" />
          <circle cx="27" cy="19" r="1.4" fill="#FFF" />
          <text x="42" y="27" fill="#C964BA" fontFamily="system-ui, sans-serif" fontWeight="800" fontSize="18" letterSpacing="-0.2">
            whiskas
          </text>
        </svg>
      );

    case 'Drools':
      return (
        <svg width="132" height="44" viewBox="0 0 132 44" role="img" aria-label="Drools" className="h-9 w-auto">
          <rect x="6" y="10" width="120" height="24" rx="12" fill="#C8102E" />
          <text x="66" y="27" textAnchor="middle" fill="#FFFFFF" fontFamily="system-ui, sans-serif" fontWeight="900" fontSize="17" letterSpacing="1.2">
            DROOLS
          </text>
        </svg>
      );

    case 'Farmina':
    case 'Farmina N&D':
      return (
        <svg width="160" height="44" viewBox="0 0 160 44" role="img" aria-label="Farmina N&D" className="h-9 w-auto">
          <circle cx="20" cy="22" r="12" fill="#3E9B55" />
          <path d="M15 24C16 17 22 14 27 14C26 20 22 25 15 24Z" fill="#E6F2E8" />
          <text x="38" y="21" fill="#FAF5E8" fontFamily="Georgia, serif" fontWeight="700" fontSize="14" letterSpacing="0.8">
            Farmina
          </text>
          <text x="38" y="33" fill="#63C87B" fontFamily="system-ui, sans-serif" fontWeight="800" fontSize="11" letterSpacing="1.4">
            N&amp;D NATURAL
          </text>
        </svg>
      );

    case 'Me-O':
      return (
        <svg width="118" height="44" viewBox="0 0 118 44" role="img" aria-label="Me-O" className="h-9 w-auto">
          <path d="M12 13L15 8L19 12H25L29 8L32 13C34 19 31 28 22 28C13 28 10 19 12 13Z" fill="#EF3A3A" />
          <text x="40" y="28" fill="#FAF5E8" fontFamily="system-ui, sans-serif" fontWeight="900" fontSize="20" letterSpacing="-0.5">
            Me-O
          </text>
        </svg>
      );

    case 'Himalaya Pet':
      return (
        <svg width="156" height="44" viewBox="0 0 156 44" role="img" aria-label="Himalaya Pet" className="h-9 w-auto">
          <path d="M12 26C12 16 20 11 29 11C28 20 22 26 12 26Z" fill="#18A886" />
          <path d="M16 28C21 23 26 20 31 19C30 25 24 30 16 28Z" fill="#F28A38" />
          <text x="38" y="24" fill="#30C4A0" fontFamily="Georgia, serif" fontWeight="700" fontSize="16" letterSpacing="0.4">
            Himalaya
          </text>
          <text x="38" y="34" fill="#D4AF37" fontFamily="system-ui, sans-serif" fontWeight="700" fontSize="8.5" letterSpacing="1.6">
            COMPANION CARE
          </text>
        </svg>
      );

    case 'Purepet':
      return (
        <svg width="136" height="44" viewBox="0 0 136 44" role="img" aria-label="Purepet" className="h-9 w-auto">
          <circle cx="19" cy="22" r="10" fill="#4F8FE3" />
          <circle cx="19" cy="22" r="4.5" fill="#F28C28" />
          <text x="36" y="27" fill="#6AA8F7" fontFamily="system-ui, sans-serif" fontWeight="800" fontSize="18" letterSpacing="0.2">
            Purepet
          </text>
        </svg>
      );

    case 'Acana':
      return (
        <svg width="134" height="44" viewBox="0 0 134 44" role="img" aria-label="Acana" className="h-9 w-auto">
          <path d="M10 30L20 12L30 30H10Z" fill="#C82642" />
          <path d="M16 30L21 20L26 30H16Z" fill="#FAF5E8" />
          <text x="37" y="27" fill="#FAF5E8" fontFamily="Georgia, serif" fontWeight="700" fontSize="18" letterSpacing="2">
            ACANA
          </text>
        </svg>
      );

    case 'Orijen':
      return (
        <svg width="138" height="44" viewBox="0 0 138 44" role="img" aria-label="Orijen" className="h-9 w-auto">
          <polygon points="20,8 31,22 20,36 9,22" fill="#18181D" stroke="#D4AF37" strokeWidth="1.5" />
          <polygon points="20,13 26,22 20,31 14,22" fill="#E5B84B" />
          <text x="38" y="27" fill="#FAF5E8" fontFamily="Georgia, serif" fontWeight="700" fontSize="18" letterSpacing="1.8">
            ORIJEN
          </text>
        </svg>
      );

    case 'Sheba':
      return (
        <svg width="124" height="44" viewBox="0 0 124 44" role="img" aria-label="Sheba" className="h-9 w-auto">
          <rect x="8" y="8" width="108" height="28" rx="4" fill="#141418" />
          <rect x="10" y="10" width="104" height="24" rx="2.5" stroke="#D4AF37" strokeWidth="1.2" fill="none" />
          <text x="62" y="27" textAnchor="middle" fill="#F4D57B" fontFamily="Georgia, serif" fontWeight="700" fontSize="17" letterSpacing="2.4">
            SHEBA
          </text>
        </svg>
      );

    case 'Signature':
      return (
        <svg width="140" height="44" viewBox="0 0 140 44" role="img" aria-label="Signature" className="h-9 w-auto">
          <rect x="6" y="10" width="128" height="24" rx="6" fill="#1C3D33" />
          <text x="70" y="26" textAnchor="middle" fill="#6EE7B7" fontFamily="Georgia, serif" fontWeight="700" fontSize="15" letterSpacing="1">
            SIGNATURE
          </text>
        </svg>
      );

    case 'TopTail':
      return (
        <svg width="130" height="44" viewBox="0 0 130 44" role="img" aria-label="TopTail" className="h-9 w-auto">
          <circle cx="20" cy="22" r="11" fill="#3B82F6" />
          <text x="38" y="27" fill="#60A5FA" fontFamily="system-ui, sans-serif" fontWeight="900" fontSize="16" letterSpacing="0.5">
            TopTail
          </text>
        </svg>
      );

    case 'Purina':
      return (
        <svg width="146" height="44" viewBox="0 0 146 44" role="img" aria-label="Purina" className="h-9 w-auto">
          <rect x="8" y="12" width="8" height="8" fill="#E11D48" />
          <rect x="18" y="12" width="8" height="8" fill="#FAF5E8" />
          <rect x="8" y="22" width="8" height="8" fill="#FAF5E8" />
          <rect x="18" y="22" width="8" height="8" fill="#E11D48" />
          <text x="34" y="27" fill="#FAF5E8" fontFamily="system-ui, sans-serif" fontWeight="900" fontSize="18" letterSpacing="1.6">
            PURINA
          </text>
        </svg>
      );

    case 'Bark Butler':
      return (
        <svg width="166" height="44" viewBox="0 0 166 44" role="img" aria-label="Bark Butler" className="h-9 w-auto">
          <circle cx="19" cy="22" r="10" fill="#E5B84B" />
          <circle cx="16" cy="18" r="2" fill="#09090B" />
          <circle cx="22" cy="18" r="2" fill="#09090B" />
          <ellipse cx="19" cy="24" rx="4" ry="3" fill="#09090B" />
          <text x="36" y="27" fill="#FAF5E8" fontFamily="Georgia, serif" fontWeight="700" fontSize="16" letterSpacing="0.8">
            BARK BUTLER
          </text>
        </svg>
      );

    default:
      return (
        <svg width="166" height="44" viewBox="0 0 166 44" role="img" aria-label={brandName} className="h-9 w-auto">
          <circle cx="19" cy="22" r="10" fill="#E5B84B" />
          <circle cx="16" cy="18" r="2" fill="#09090B" />
          <circle cx="22" cy="18" r="2" fill="#09090B" />
          <ellipse cx="19" cy="24" rx="4" ry="3" fill="#09090B" />
          <text x="36" y="27" fill="#FAF5E8" fontFamily="Georgia, serif" fontWeight="700" fontSize="15" letterSpacing="0.8">
            {brandName.toUpperCase()}
          </text>
        </svg>
      );
  }
};
