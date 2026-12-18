import React from 'react';
import { HERO_MAP, PET_MAP, UNIT_MAP } from '../data/roster';
import { HeroId, UnitDef } from '../types/game';

const INK = '#090D16';

export const HeroAvatarIcon: React.FC<{ heroId: HeroId; size?: number }> = ({
  heroId,
  size = 44,
}) => {
  const hero = HERO_MAP[heroId] || HERO_MAP.jm;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
      <rect x="6" y="6" width="52" height="52" rx="10" fill={hero.secondaryColor} stroke={INK} strokeWidth="3.2" />
      <rect x="22" y="8" width="20" height="5" rx="1.5" fill={hero.primaryColor} stroke={INK} strokeWidth="2" />
      <rect x="19" y="14" width="26" height="20" rx="4" fill="#FDE68A" stroke={INK} strokeWidth="2.8" />
      <path d="M17 20 L47 20 L45 12 L19 12 Z" fill={hero.primaryColor} stroke={INK} strokeWidth="2.4" />
      <rect x="25" y="22" width="4" height="7" rx="1" fill={heroId === 'jm' ? INK : hero.visorColor} />
      <rect x="35" y="22" width="4" height="7" rx="1" fill={heroId === 'jm' ? INK : hero.visorColor} />
      <rect x="16" y="35" width="32" height="18" rx="3" fill={hero.primaryColor} stroke={INK} strokeWidth="2.8" />
      <polygon points="32,38 38,44 32,50 26,44" fill={hero.accentColor} stroke={INK} strokeWidth="1.6" />
      {hero.weaponStyle === 'chrono_staff' && (
        <g>
          <line x1="51" y1="16" x2="51" y2="52" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="51" cy="15" r="4.8" fill="#FDE047" stroke={INK} strokeWidth="2.2" />
        </g>
      )}
      {hero.weaponStyle === 'crimson_blade' && (
        <polygon points="49,13 55,19 49,47 45,45" fill="#F59E0B" stroke={INK} strokeWidth="2.2" />
      )}
      {hero.weaponStyle === 'hive_beacon' && (
        <g>
          <polygon points="51,14 56,21 51,28 46,21" fill="#F472B6" stroke={INK} strokeWidth="2.2" />
          <line x1="51" y1="28" x2="51" y2="50" stroke="#A855F7" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

function renderUnitBody(unit: UnitDef): React.ReactNode {
  switch (unit.id) {
    // === 4 FARMS ===
    case 1: // Sunpetal Sprout Farm
      return (
        <g>
          <rect x="14" y="48" width="36" height="8" rx="2" fill="#15803D" stroke={INK} strokeWidth="2.6" />
          <rect x="29" y="30" width="7" height="19" rx="1.5" fill="#22C55E" stroke={INK} strokeWidth="2.4" />
          <rect x="25" y="7" width="14" height="9" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="25" y="33" width="14" height="9" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="14" y="18" width="10" height="13" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="40" y="18" width="10" height="13" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="16" y="10" width="10" height="10" rx="2" fill="#FDE047" stroke={INK} strokeWidth="2.1" />
          <rect x="38" y="10" width="10" height="10" rx="2" fill="#FDE047" stroke={INK} strokeWidth="2.1" />
          <rect x="16" y="29" width="10" height="10" rx="2" fill="#EAB308" stroke={INK} strokeWidth="2.1" />
          <rect x="38" y="29" width="10" height="10" rx="2" fill="#EAB308" stroke={INK} strokeWidth="2.1" />
          <rect x="22" y="15" width="20" height="19" rx="3" fill="#783F1D" stroke={INK} strokeWidth="2.6" />
          <rect x="26" y="20" width="3.4" height="8" rx="1" fill={INK} />
          <rect x="34.6" y="20" width="3.4" height="8" rx="1" fill={INK} />
          <polygon points="32,3 36,7 32,11 28,7" fill="#FEF08A" stroke={INK} strokeWidth="1.6" />
        </g>
      );

    case 2: // Dewdrop Crystal Greenhouse
      return (
        <g>
          <rect x="11" y="42" width="42" height="13" rx="2.5" fill="#64748B" stroke={INK} strokeWidth="2.6" />
          <rect x="15" y="38" width="34" height="5" rx="1.5" fill="#475569" stroke={INK} strokeWidth="2" />
          <path d="M16 38 L16 20 L32 10 L48 20 L48 38 Z" fill="#7DD3FC" fillOpacity="0.82" stroke={INK} strokeWidth="2.6" />
          <line x1="32" y1="10" x2="32" y2="38" stroke="#F8FAFC" strokeWidth="2.2" />
          <line x1="16" y1="25" x2="48" y2="25" stroke="#F8FAFC" strokeWidth="2.2" />
          <polygon points="32,16 39,26 32,35 25,26" fill="#38BDF8" stroke={INK} strokeWidth="2" />
          <polygon points="32,19 36,26 32,32 28,26" fill="#E0F2FE" />
        </g>
      );

    case 41: // Honeycomb Apiary Farm
      return (
        <g>
          <rect x="11" y="43" width="42" height="12" rx="2.5" fill="#92400E" stroke={INK} strokeWidth="2.6" />
          <polygon points="32,11 48,19 48,36 32,44 16,36 16,19" fill="#FBBF24" stroke={INK} strokeWidth="2.6" />
          <polygon points="32,17 41,22 41,33 32,38 23,33 23,22" fill="#D97706" stroke={INK} strokeWidth="1.8" />
          <rect x="26" y="23" width="12" height="10" rx="2" fill={INK} />
          <polygon points="32,39 36,46 28,46" fill="#FDE047" stroke={INK} strokeWidth="1.8" />
          <ellipse cx="51" cy="15" rx="6" ry="4" fill="#FACC15" stroke={INK} strokeWidth="2" />
          <line x1="51" y1="11" x2="51" y2="19" stroke={INK} strokeWidth="2" />
          <ellipse cx="49" cy="10" rx="3" ry="2" fill="#E0F2FE" stroke={INK} strokeWidth="1.4" />
        </g>
      );

    case 42: // Astral Hydro-Pod
      return (
        <g>
          <rect x="12" y="45" width="40" height="10" rx="2.5" fill="#1E1B4B" stroke={INK} strokeWidth="2.6" />
          <rect x="15" y="23" width="6" height="22" rx="1.5" fill="#0284C7" stroke={INK} strokeWidth="2.2" />
          <rect x="43" y="23" width="6" height="22" rx="1.5" fill="#0284C7" stroke={INK} strokeWidth="2.2" />
          <ellipse cx="32" cy="24" rx="18" ry="6" fill="none" stroke="#EC4899" strokeWidth="3" transform="rotate(-22 32 24)" />
          <ellipse cx="32" cy="24" rx="17" ry="5.5" fill="none" stroke="#38BDF8" strokeWidth="2.4" transform="rotate(24 32 24)" />
          <polygon points="32,10 42,24 32,38 22,24" fill="#38BDF8" stroke={INK} strokeWidth="2.5" />
          <polygon points="32,15 37,24 32,33 27,24" fill="#E0F2FE" />
        </g>
      );

    // === 18 PLANT DEFENDERS ===
    case 3: // Peashooter Sprout
      return (
        <g>
          <rect x="16" y="46" width="32" height="9" rx="2.5" fill="#15803D" stroke={INK} strokeWidth="2.6" />
          <rect x="27" y="30" width="10" height="18" rx="2" fill="#22C55E" stroke={INK} strokeWidth="2.4" />
          <rect x="13" y="13" width="28" height="21" rx="4" fill="#22C55E" stroke={INK} strokeWidth="2.6" />
          <rect x="12" y="9" width="30" height="6" rx="2" fill="#86EFAC" stroke={INK} strokeWidth="2.2" />
          <rect x="38" y="17" width="16" height="11" rx="2.5" fill="#4ADE80" stroke={INK} strokeWidth="2.4" />
          <rect x="51" y="19" width="4" height="7" rx="1" fill={INK} />
          <rect x="21" y="19" width="3.5" height="8" rx="1" fill={INK} />
          <rect x="29" y="19" width="3.5" height="8" rx="1" fill={INK} />
        </g>
      );

    case 4: // Thorn Bramble
      return (
        <g>
          <rect x="28" y="39" width="8" height="17" rx="2" fill="#15803D" stroke={INK} strokeWidth="2.4" />
          <rect x="24" y="6" width="16" height="12" rx="2" fill="#DC2626" stroke={INK} strokeWidth="2.5" />
          <rect x="24" y="38" width="16" height="12" rx="2" fill="#DC2626" stroke={INK} strokeWidth="2.5" />
          <rect x="7" y="21" width="14" height="14" rx="2" fill="#DC2626" stroke={INK} strokeWidth="2.5" />
          <rect x="43" y="21" width="14" height="14" rx="2" fill="#DC2626" stroke={INK} strokeWidth="2.5" />
          <rect x="19" y="15" width="26" height="25" rx="3" fill={INK} />
          <rect x="25" y="21" width="4" height="12" rx="1" fill="#FEF08A" />
          <rect x="35" y="21" width="4" height="12" rx="1" fill="#FEF08A" />
          <polygon points="32,2 36,9 28,9" fill="#FB923C" stroke={INK} strokeWidth="1.6" />
          <polygon points="4,28 11,24 11,32" fill="#FB923C" stroke={INK} strokeWidth="1.6" />
          <polygon points="60,28 53,24 53,32" fill="#FB923C" stroke={INK} strokeWidth="1.6" />
        </g>
      );

    case 5: // Clover Dart-Shooter
      return (
        <g>
          <rect x="27" y="32" width="10" height="23" rx="2" fill="#10B981" stroke={INK} strokeWidth="2.4" />
          <rect x="10" y="20" width="10" height="10" rx="2" fill="#2DD4BF" stroke={INK} strokeWidth="2.2" />
          <rect x="44" y="20" width="10" height="10" rx="2" fill="#2DD4BF" stroke={INK} strokeWidth="2.2" />
          <rect x="18" y="17" width="28" height="18" rx="4" fill="#34D399" stroke={INK} strokeWidth="2.6" />
          <rect x="24" y="22" width="3.5" height="7" rx="1" fill={INK} />
          <rect x="33" y="22" width="3.5" height="7" rx="1" fill={INK} />
          <polygon points="38,20 55,10 58,15 41,25" fill="#A7F3D0" stroke={INK} strokeWidth="2.2" />
          <circle cx="26" cy="11" r="5" fill="#4ADE80" stroke={INK} strokeWidth="2" />
          <circle cx="38" cy="11" r="5" fill="#4ADE80" stroke={INK} strokeWidth="2" />
        </g>
      );

    case 6: // Pebble Moss-Catapult
      return (
        <g>
          <rect x="10" y="36" width="44" height="18" rx="3" fill="#64748B" stroke={INK} strokeWidth="2.6" />
          <rect x="10" y="34" width="44" height="6" rx="1.5" fill="#84CC16" stroke={INK} strokeWidth="2" />
          <rect x="20" y="42" width="4" height="7" rx="1" fill={INK} />
          <rect x="32" y="42" width="4" height="7" rx="1" fill={INK} />
          <path d="M20 35 L40 16 L46 21 L26 37 Z" fill="#92400E" stroke={INK} strokeWidth="2.4" />
          <rect x="36" y="8" width="16" height="14" rx="3" fill="#94A3B8" stroke={INK} strokeWidth="2.4" />
          <rect x="38" y="8" width="12" height="5" rx="1" fill="#BEF264" stroke={INK} strokeWidth="1.6" />
        </g>
      );

    case 7: // Dandelion Flak Cannon
      return (
        <g>
          <rect x="14" y="44" width="36" height="11" rx="2.5" fill="#475569" stroke={INK} strokeWidth="2.6" />
          <rect x="22" y="25" width="20" height="20" rx="3" fill="#CBD5E1" stroke={INK} strokeWidth="2.6" />
          <polygon points="36,15 54,6 57,14 41,24" fill="#F8FAFC" stroke={INK} strokeWidth="2.4" />
          <circle cx="29" cy="14" r="10" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <circle cx="29" cy="14" r="6" fill="none" stroke="#FACC15" strokeWidth="2.5" />
          <rect x="26" y="30" width="3.5" height="7" rx="1" fill={INK} />
          <rect x="34" y="30" width="3.5" height="7" rx="1" fill={INK} />
        </g>
      );

    case 8: // Root-Thumper Bamboo
      return (
        <g>
          <rect x="17" y="43" width="11" height="13" rx="2" fill="#B45309" stroke={INK} strokeWidth="2.6" />
          <rect x="36" y="43" width="11" height="13" rx="2" fill="#B45309" stroke={INK} strokeWidth="2.6" />
          <rect x="16" y="16" width="32" height="29" rx="3" fill="#D97706" stroke={INK} strokeWidth="2.6" />
          <rect x="7" y="24" width="10" height="21" rx="2" fill="#F59E0B" stroke={INK} strokeWidth="2.5" />
          <rect x="47" y="24" width="10" height="21" rx="2" fill="#F59E0B" stroke={INK} strokeWidth="2.5" />
          <rect x="16" y="11" width="32" height="7" rx="2" fill="#84CC16" stroke={INK} strokeWidth="2.2" />
          <rect x="22" y="23" width="20" height="12" rx="2" fill={INK} />
          <rect x="25" y="25" width="4" height="8" rx="1" fill="#FDE047" />
          <rect x="35" y="25" width="4" height="8" rx="1" fill="#FDE047" />
        </g>
      );

    case 9: // Dew-Drop Pitcher
      return (
        <g>
          <rect x="16" y="22" width="32" height="32" rx="7" fill="#0284C7" stroke={INK} strokeWidth="2.8" />
          <rect x="8" y="29" width="8" height="12" rx="2" fill="#22C55E" stroke={INK} strokeWidth="2.2" />
          <rect x="48" y="29" width="8" height="12" rx="2" fill="#22C55E" stroke={INK} strokeWidth="2.2" />
          <path d="M15 21 L45 12 L48 18 L18 27 Z" fill="#38BDF8" stroke={INK} strokeWidth="2.4" />
          <polygon points="32,7 38,14 32,21 26,14" fill="#BAE6FD" stroke={INK} strokeWidth="2" />
          <rect x="25" y="33" width="3.5" height="8" rx="1" fill="#E0F2FE" />
          <rect x="35.5" y="33" width="3.5" height="8" rx="1" fill="#E0F2FE" />
        </g>
      );

    case 10: // Twin-Pod Pea Turret
      return (
        <g>
          <rect x="15" y="45" width="34" height="10" rx="2.5" fill="#047857" stroke={INK} strokeWidth="2.6" />
          <rect x="12" y="16" width="30" height="28" rx="4" fill="#10B981" stroke={INK} strokeWidth="2.6" />
          <rect x="10" y="10" width="34" height="8" rx="2" fill="#065F46" stroke={INK} strokeWidth="2.2" />
          <rect x="6" y="24" width="8" height="12" rx="2" fill="#6EE7B7" stroke={INK} strokeWidth="2.2" />
          <rect x="39" y="20" width="18" height="8" rx="2" fill="#34D399" stroke={INK} strokeWidth="2.2" />
          <rect x="39" y="31" width="18" height="8" rx="2" fill="#34D399" stroke={INK} strokeWidth="2.2" />
          <rect x="20" y="22" width="3.5" height="8" rx="1" fill={INK} />
          <rect x="29" y="22" width="3.5" height="8" rx="1" fill={INK} />
        </g>
      );

    case 11: // Crystal Cactus Sniper
      return (
        <g>
          <rect x="24" y="16" width="16" height="39" rx="3" fill="#0D9488" stroke={INK} strokeWidth="2.6" />
          <path d="M12 24 L12 37 L24 37 L24 31 L18 31 L18 24 Z" fill="#0D9488" stroke={INK} strokeWidth="2.2" />
          <polygon points="32,4 38,11 32,17 26,11" fill="#A5F3FC" stroke={INK} strokeWidth="2" />
          <rect x="36" y="21" width="22" height="7" rx="1.5" fill="#06B6D4" stroke={INK} strokeWidth="2.2" />
          <rect x="26" y="22" width="3" height="7" rx="1" fill="#A5F3FC" />
          <rect x="33" y="22" width="3" height="7" rx="1" fill="#A5F3FC" />
        </g>
      );

    case 12: // Acidic Pitcher Vat
      return (
        <g>
          <rect x="14" y="23" width="36" height="31" rx="8" fill="#A21CAF" stroke={INK} strokeWidth="2.8" />
          <rect x="12" y="20" width="40" height="7" rx="2" fill="#3B0764" stroke={INK} strokeWidth="2.4" />
          <path d="M16 18 L44 10 L47 16 L19 23 Z" fill="#D946EF" stroke={INK} strokeWidth="2.2" />
          <rect x="26" y="8" width="11" height="11" rx="2" fill="#F0ABFC" stroke={INK} strokeWidth="2" />
          <rect x="24" y="33" width="4" height="9" rx="1" fill="#F5D0FE" />
          <rect x="36" y="33" width="4" height="9" rx="1" fill="#F5D0FE" />
        </g>
      );

    case 13: // Bramble Mortar Oak
      return (
        <g>
          <rect x="16" y="42" width="11" height="14" rx="2" fill="#5C3A21" stroke={INK} strokeWidth="2.6" />
          <rect x="37" y="42" width="11" height="14" rx="2" fill="#5C3A21" stroke={INK} strokeWidth="2.6" />
          <rect x="15" y="15" width="34" height="29" rx="3" fill="#78350F" stroke={INK} strokeWidth="2.8" />
          <polygon points="15,15 21,6 27,15 32,5 37,15 43,6 49,15" fill="#15803D" stroke={INK} strokeWidth="2.2" />
          <rect x="6" y="22" width="11" height="22" rx="2" fill="#16A34A" stroke={INK} strokeWidth="2.4" />
          <rect x="47" y="22" width="11" height="22" rx="2" fill="#16A34A" stroke={INK} strokeWidth="2.4" />
          <rect x="22" y="23" width="20" height="12" rx="2" fill={INK} />
          <rect x="25" y="25" width="4" height="8" rx="1" fill="#86EFAC" />
          <rect x="35" y="25" width="4" height="8" rx="1" fill="#86EFAC" />
        </g>
      );

    case 14: // Snapdragon Inferno
      return (
        <g>
          <rect x="27" y="39" width="10" height="16" rx="2" fill="#9A3412" stroke={INK} strokeWidth="2.4" />
          <polygon points="18,16 24,5 28,16" fill="#FDE047" stroke={INK} strokeWidth="2" />
          <polygon points="46,16 40,5 36,16" fill="#FDE047" stroke={INK} strokeWidth="2" />
          <path d="M12 16 L46 12 L52 24 L14 27 Z" fill="#EA580C" stroke={INK} strokeWidth="2.6" />
          <path d="M14 31 L52 29 L47 41 L14 41 Z" fill="#DC2626" stroke={INK} strokeWidth="2.6" />
          <polygon points="24,26 28,31 32,26 36,31 40,26 44,31 48,25" fill="#FEF08A" stroke={INK} strokeWidth="1.4" />
          <rect x="22" y="18" width="4" height="5" rx="1" fill="#FEF08A" />
        </g>
      );

    case 15: // Lotus Prism Tower
      return (
        <g>
          <rect x="14" y="45" width="36" height="10" rx="2.5" fill="#9D174D" stroke={INK} strokeWidth="2.6" />
          <polygon points="12,45 18,22 26,45" fill="#EC4899" stroke={INK} strokeWidth="2.4" />
          <polygon points="52,45 46,22 38,45" fill="#EC4899" stroke={INK} strokeWidth="2.4" />
          <polygon points="20,45 32,16 44,45" fill="#F472B6" stroke={INK} strokeWidth="2.4" />
          <polygon points="32,6 42,20 32,34 22,20" fill="#F9A8D4" stroke={INK} strokeWidth="2.5" />
          <polygon points="32,12 37,20 32,28 27,20" fill="#FFFFFF" />
        </g>
      );

    case 16: // Venus Void-Snapper
      return (
        <g>
          <rect x="27" y="40" width="10" height="15" rx="2" fill="#581C87" stroke={INK} strokeWidth="2.4" />
          <path d="M10 18 L48 11 L54 24 L14 28 Z" fill="#9333EA" stroke={INK} strokeWidth="2.6" />
          <path d="M13 33 L53 30 L48 43 L14 43 Z" fill="#6B21A8" stroke={INK} strokeWidth="2.6" />
          <rect x="20" y="25" width="5" height="6" rx="1" fill="#E9D5FF" stroke={INK} strokeWidth="1.4" />
          <rect x="30" y="24" width="5" height="6" rx="1" fill="#E9D5FF" stroke={INK} strokeWidth="1.4" />
          <rect x="40" y="23" width="5" height="6" rx="1" fill="#E9D5FF" stroke={INK} strokeWidth="1.4" />
          <circle cx="24" cy="18" r="3" fill="#F0ABFC" stroke={INK} strokeWidth="1.4" />
        </g>
      );

    case 17: // Tectonic Bonsai
      return (
        <g>
          <rect x="16" y="43" width="11" height="13" rx="2" fill="#92400E" stroke={INK} strokeWidth="2.6" />
          <rect x="37" y="43" width="11" height="13" rx="2" fill="#92400E" stroke={INK} strokeWidth="2.6" />
          <rect x="16" y="22" width="32" height="23" rx="3" fill="#D97706" stroke={INK} strokeWidth="2.6" />
          <polygon points="32,4 44,13 32,21 20,13" fill="#FDE047" stroke={INK} strokeWidth="2.4" />
          <rect x="7" y="24" width="10" height="18" rx="2" fill="#B45309" stroke={INK} strokeWidth="2.2" />
          <rect x="47" y="24" width="10" height="18" rx="2" fill="#B45309" stroke={INK} strokeWidth="2.2" />
          <rect x="22" y="27" width="20" height="11" rx="2" fill={INK} />
          <rect x="26" y="29" width="3.5" height="7" rx="1" fill="#FDE047" />
          <rect x="34.5" y="29" width="3.5" height="7" rx="1" fill="#FDE047" />
        </g>
      );

    case 18: // Orchid Tesla Coil
      return (
        <g>
          <rect x="16" y="46" width="32" height="9" rx="2.5" fill="#1E293B" stroke={INK} strokeWidth="2.6" />
          <rect x="28" y="20" width="8" height="27" rx="2" fill="#B45309" stroke={INK} strokeWidth="2.4" />
          <polygon points="10,27 28,22 28,36" fill="#0284C7" stroke={INK} strokeWidth="2.4" />
          <polygon points="54,27 36,22 36,36" fill="#0284C7" stroke={INK} strokeWidth="2.4" />
          <circle cx="32" cy="14" r="9" fill="#38BDF8" stroke={INK} strokeWidth="2.6" />
          <polyline points="22,8 28,13 24,18" fill="none" stroke="#FEF08A" strokeWidth="2.2" strokeLinecap="round" />
          <polyline points="42,8 36,13 40,18" fill="none" stroke="#FEF08A" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 19: // Solar Helios Sunflower
      return (
        <g>
          <rect x="16" y="47" width="32" height="8" rx="2" fill="#B45309" stroke={INK} strokeWidth="2.6" />
          <rect x="27" y="32" width="10" height="16" rx="2" fill="#D97706" stroke={INK} strokeWidth="2.4" />
          <ellipse cx="32" cy="22" rx="22" ry="22" fill="none" stroke="#FEF08A" strokeWidth="2.2" strokeDasharray="5 4" />
          <rect x="25" y="5" width="14" height="9" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.1" />
          <rect x="25" y="31" width="14" height="9" rx="2" fill="#F59E0B" stroke={INK} strokeWidth="2.1" />
          <rect x="12" y="16" width="10" height="13" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.1" />
          <rect x="42" y="16" width="10" height="13" rx="2" fill="#FACC15" stroke={INK} strokeWidth="2.1" />
          <rect x="21" y="13" width="22" height="20" rx="3" fill="#92400E" stroke={INK} strokeWidth="2.6" />
          <rect x="25" y="19" width="4" height="8" rx="1" fill="#FEF08A" />
          <rect x="35" y="19" width="4" height="8" rx="1" fill="#FEF08A" />
        </g>
      );

    case 20: // World-Tree Yggdrasil Sapling
      return (
        <g>
          <rect x="14" y="47" width="36" height="8" rx="2" fill="#F59E0B" stroke={INK} strokeWidth="2.4" />
          <rect x="26" y="30" width="12" height="18" rx="2" fill="#78350F" stroke={INK} strokeWidth="2.4" />
          <rect x="10" y="25" width="44" height="10" rx="2.5" fill="#059669" stroke={INK} strokeWidth="2.4" />
          <rect x="15" y="16" width="34" height="10" rx="2.5" fill="#10B981" stroke={INK} strokeWidth="2.4" />
          <rect x="21" y="7" width="22" height="10" rx="2.5" fill="#6EE7B7" stroke={INK} strokeWidth="2.4" />
          <polygon points="8,30 15,24 15,36" fill="#A7F3D0" stroke={INK} strokeWidth="1.8" />
          <polygon points="56,30 49,24 49,36" fill="#A7F3D0" stroke={INK} strokeWidth="1.8" />
          <polygon points="32,12 37,20 32,28 27,20" fill="#FEF08A" stroke={INK} strokeWidth="1.8" />
        </g>
      );

    // === 20 BUG SUMMONERS ===
    case 21: // Worker Ant Hill
      return (
        <g>
          <polygon points="8,52 20,20 44,20 56,52" fill="#B91C1C" stroke={INK} strokeWidth="2.8" />
          <rect x="24" y="10" width="16" height="10" rx="2" fill="#EF4444" stroke={INK} strokeWidth="2.4" />
          <path d="M26 10 L21 4 M38 10 L43 4" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <rect x="22" y="30" width="20" height="18" rx="4" fill={INK} />
          <rect x="26" y="34" width="3.5" height="8" rx="1" fill="#FCA5A5" />
          <rect x="34.5" y="34" width="3.5" height="8" rx="1" fill="#FCA5A5" />
        </g>
      );

    case 22: // Mosquito & Gnat Nest
      return (
        <g>
          <rect x="14" y="45" width="36" height="9" rx="2.5" fill="#0369A1" stroke={INK} strokeWidth="2.6" />
          <rect x="19" y="17" width="8" height="29" rx="2" fill="#0EA5E9" stroke={INK} strokeWidth="2.4" />
          <rect x="37" y="17" width="8" height="29" rx="2" fill="#0EA5E9" stroke={INK} strokeWidth="2.4" />
          <ellipse cx="32" cy="30" rx="9" ry="12" fill="#BAE6FD" stroke={INK} strokeWidth="2.4" />
          <ellipse cx="32" cy="11" rx="14" ry="4.5" fill="none" stroke="#38BDF8" strokeWidth="3" />
          <rect x="27" y="26" width="3" height="6" rx="1" fill={INK} />
          <rect x="34" y="26" width="3" height="6" rx="1" fill={INK} />
        </g>
      );

    case 23: // Earthworm Burrow
      return (
        <g>
          <rect x="8" y="38" width="48" height="16" rx="4" fill="#92400E" stroke={INK} strokeWidth="2.8" />
          <ellipse cx="32" cy="38" rx="18" ry="8" fill={INK} />
          <polygon points="14,38 18,22 23,38" fill="#F59E0B" stroke={INK} strokeWidth="2" />
          <polygon points="41,38 46,22 50,38" fill="#F59E0B" stroke={INK} strokeWidth="2" />
          <rect x="25" y="14" width="14" height="24" rx="5" fill="#D97706" stroke={INK} strokeWidth="2.5" />
          <rect x="28" y="20" width="3" height="6" rx="1" fill="#FEF08A" />
          <rect x="33" y="20" width="3" height="6" rx="1" fill="#FEF08A" />
        </g>
      );

    case 24: // Pillbug Roll-Den
      return (
        <g>
          <rect x="10" y="42" width="44" height="12" rx="3" fill="#475569" stroke={INK} strokeWidth="2.6" />
          <path d="M12 42 C12 18 52 18 52 42 Z" fill="#94A3B8" stroke={INK} strokeWidth="2.8" />
          <path d="M22 23 L22 42 M32 20 L32 42 M42 23 L42 42" stroke="#CBD5E1" strokeWidth="2.5" />
          <rect x="22" y="30" width="20" height="8" rx="2" fill={INK} />
          <rect x="25" y="32" width="14" height="4" rx="1" fill="#E2E8F0" />
        </g>
      );

    case 25: // Firefly Lantern Bush
      return (
        <g>
          <rect x="12" y="18" width="40" height="32" rx="8" fill="#15803D" stroke={INK} strokeWidth="2.8" />
          <circle cx="13" cy="40" r="6" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <circle cx="51" cy="40" r="6" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="22" y="26" width="20" height="12" rx="3" fill={INK} />
          <rect x="26" y="28" width="4" height="7" rx="1" fill="#FEF08A" />
          <rect x="34" y="28" width="4" height="7" rx="1" fill="#FEF08A" />
          <circle cx="32" cy="13" r="5" fill="#FEF9C3" stroke={INK} strokeWidth="2" />
        </g>
      );

    case 26: // Rhino Beetle Barracks
      return (
        <g>
          <rect x="12" y="20" width="40" height="34" rx="3" fill="#312E81" stroke={INK} strokeWidth="2.8" />
          <path d="M16 20 L10 6 L22 14 Z" fill="#818CF8" stroke={INK} strokeWidth="2.2" />
          <path d="M48 20 L54 6 L42 14 Z" fill="#818CF8" stroke={INK} strokeWidth="2.2" />
          <rect x="21" y="29" width="22" height="17" rx="2" fill={INK} />
          <rect x="25" y="33" width="4" height="8" rx="1" fill="#A5B4FC" />
          <rect x="35" y="33" width="4" height="8" rx="1" fill="#A5B4FC" />
        </g>
      );

    case 27: // Hornet Hive
      return (
        <g>
          <path d="M10 52 L32 10 L54 52" fill="none" stroke="#78350F" strokeWidth="5" strokeLinejoin="round" />
          <path d="M10 52 L32 10 L54 52" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="32" cy="34" rx="14" ry="16" fill="#F59E0B" stroke={INK} strokeWidth="2.6" />
          <rect x="20" y="27" width="24" height="5" fill={INK} />
          <rect x="20" y="37" width="24" height="5" fill={INK} />
          <rect x="26" y="28" width="3.5" height="5" fill="#FDE047" />
          <rect x="34.5" y="28" width="3.5" height="5" fill="#FDE047" />
        </g>
      );

    case 28: // Star-Nose Mole Tunnel
      return (
        <g>
          <rect x="10" y="20" width="44" height="34" rx="4" fill="#78350F" stroke={INK} strokeWidth="2.8" />
          <rect x="18" y="26" width="28" height="28" rx="10" fill={INK} />
          <polygon points="32,14 36,24 46,24 38,30 41,40 32,34 23,40 26,30 18,24 28,24" fill="#FB7185" stroke={INK} strokeWidth="2" />
          <rect x="27" y="26" width="3" height="5" rx="1" fill="#FDA4AF" />
          <rect x="34" y="26" width="3" height="5" rx="1" fill="#FDA4AF" />
        </g>
      );

    case 29: // Termite Soldier Mound
      return (
        <g>
          <rect x="12" y="26" width="11" height="28" rx="2" fill="#EA580C" stroke={INK} strokeWidth="2.4" />
          <rect x="41" y="26" width="11" height="28" rx="2" fill="#EA580C" stroke={INK} strokeWidth="2.4" />
          <rect x="23" y="14" width="18" height="40" rx="3" fill="#FB923C" stroke={INK} strokeWidth="2.6" />
          <path d="M24 14 L18 6 L28 11 Z" fill="#FED7AA" stroke={INK} strokeWidth="1.8" />
          <path d="M40 14 L46 6 L36 11 Z" fill="#FED7AA" stroke={INK} strokeWidth="1.8" />
          <rect x="25" y="28" width="14" height="14" rx="2" fill={INK} />
          <rect x="27" y="31" width="3" height="7" rx="1" fill="#FDBA74" />
          <rect x="34" y="31" width="3" height="7" rx="1" fill="#FDBA74" />
        </g>
      );

    case 30: // Cicada Burrower Pit
      return (
        <g>
          <rect x="10" y="34" width="44" height="20" rx="4" fill="#0F766E" stroke={INK} strokeWidth="2.8" />
          <ellipse cx="32" cy="34" rx="16" ry="7" fill={INK} />
          <ellipse cx="32" cy="22" rx="18" ry="6" fill="none" stroke="#5EEAD4" strokeWidth="2.6" />
          <polygon points="32,8 41,23 32,38 23,23" fill="#2DD4BF" stroke={INK} strokeWidth="2.4" />
          <polygon points="32,14 36,23 32,32 28,23" fill="#99F6E4" />
        </g>
      );

    case 31: // Widow Spider Web-Lair
      return (
        <g>
          <path d="M12 54 L12 18 L32 10 L52 18 L52 54 Z" fill="#581C87" stroke={INK} strokeWidth="2.8" />
          <rect x="19" y="22" width="26" height="28" rx="3" fill={INK} />
          <line x1="19" y1="22" x2="45" y2="50" stroke="#E879F9" strokeWidth="2.2" />
          <line x1="45" y1="22" x2="19" y2="50" stroke="#E879F9" strokeWidth="2.2" />
          <circle cx="25" cy="31" r="2.8" fill="#F472B6" />
          <circle cx="39" cy="31" r="2.8" fill="#F472B6" />
          <circle cx="29" cy="25" r="2.2" fill="#F472B6" />
          <circle cx="35" cy="25" r="2.2" fill="#F472B6" />
        </g>
      );

    case 32: // Emerald Wasp Spire
      return (
        <g>
          <polygon points="20,54 26,16 38,16 44,54" fill="#059669" stroke={INK} strokeWidth="2.6" />
          <polygon points="8,22 25,26 14,38" fill="#6EE7B7" stroke={INK} strokeWidth="2.2" />
          <polygon points="56,22 39,26 50,38" fill="#6EE7B7" stroke={INK} strokeWidth="2.2" />
          <polygon points="32,5 38,15 32,22 26,15" fill="#A7F3D0" stroke={INK} strokeWidth="2" />
          <rect x="26" y="30" width="12" height="14" rx="2" fill={INK} />
          <rect x="28" y="33" width="3" height="6" rx="1" fill="#34D399" />
          <rect x="33" y="33" width="3" height="6" rx="1" fill="#34D399" />
        </g>
      );

    case 33: // Centipede Trench
      return (
        <g>
          <rect x="10" y="28" width="44" height="26" rx="4" fill="#9F1239" stroke={INK} strokeWidth="2.8" />
          <polygon points="14,28 19,14 24,28" fill="#F8FAFC" stroke={INK} strokeWidth="2" />
          <polygon points="27,28 32,12 37,28" fill="#F8FAFC" stroke={INK} strokeWidth="2" />
          <polygon points="40,28 45,14 50,28" fill="#F8FAFC" stroke={INK} strokeWidth="2" />
          <rect x="20" y="33" width="24" height="15" rx="3" fill={INK} />
          <rect x="24" y="36" width="4" height="7" rx="1" fill="#FB7185" />
          <rect x="36" y="36" width="4" height="7" rx="1" fill="#FB7185" />
        </g>
      );

    case 34: // Scythe Mantis Shrine
      return (
        <g>
          <rect x="12" y="16" width="40" height="8" rx="2" fill="#3F6212" stroke={INK} strokeWidth="2.4" />
          <rect x="16" y="24" width="8" height="30" rx="1.5" fill="#4D7C0F" stroke={INK} strokeWidth="2.4" />
          <rect x="40" y="24" width="8" height="30" rx="1.5" fill="#4D7C0F" stroke={INK} strokeWidth="2.4" />
          <path d="M12 10 L46 38" stroke="#A3E635" strokeWidth="5" strokeLinecap="round" />
          <path d="M52 10 L18 38" stroke="#A3E635" strokeWidth="5" strokeLinecap="round" />
          <rect x="26" y="28" width="12" height="10" rx="2" fill={INK} />
          <rect x="28" y="30" width="3" height="5" fill="#ECFCCB" />
          <rect x="33" y="30" width="3" height="5" fill="#ECFCCB" />
        </g>
      );

    case 35: // Acidic Grub Pit
      return (
        <g>
          <rect x="10" y="34" width="44" height="20" rx="4" fill="#3B0764" stroke={INK} strokeWidth="2.8" />
          <ellipse cx="32" cy="34" rx="18" ry="8" fill="#A855F7" stroke={INK} strokeWidth="2.2" />
          <circle cx="20" cy="25" r="7" fill="#D8B4FE" stroke={INK} strokeWidth="2.2" />
          <circle cx="33" cy="20" r="9" fill="#C084FC" stroke={INK} strokeWidth="2.2" />
          <circle cx="45" cy="26" r="6" fill="#E9D5FF" stroke={INK} strokeWidth="2.2" />
        </g>
      );

    case 36: // Goliath Cicada Cocoon
      return (
        <g>
          <ellipse cx="32" cy="34" rx="16" ry="20" fill="#0D9488" stroke={INK} strokeWidth="2.8" />
          <rect x="17" y="26" width="30" height="5" rx="1.5" fill="#FDE047" stroke={INK} strokeWidth="1.8" />
          <rect x="17" y="37" width="30" height="5" rx="1.5" fill="#FDE047" stroke={INK} strokeWidth="1.8" />
          <polygon points="32,6 38,14 32,22 26,14" fill="#5EEAD4" stroke={INK} strokeWidth="2" />
        </g>
      );

    case 37: // Obsidian Scorpion Fortress
      return (
        <g>
          <rect x="14" y="22" width="36" height="32" rx="3" fill="#1E1B4B" stroke={INK} strokeWidth="2.8" />
          <path d="M12 28 L8 10 L18 14" fill="none" stroke="#A855F7" strokeWidth="5" strokeLinecap="round" />
          <path d="M52 28 L56 10 L46 14" fill="none" stroke="#A855F7" strokeWidth="5" strokeLinecap="round" />
          <circle cx="19" cy="14" r="4" fill="#F0ABFC" stroke={INK} strokeWidth="1.8" />
          <circle cx="45" cy="14" r="4" fill="#F0ABFC" stroke={INK} strokeWidth="1.8" />
          <rect x="22" y="32" width="20" height="10" rx="2" fill={INK} />
          <rect x="25" y="34" width="14" height="5" rx="1" fill="#E879F9" />
        </g>
      );

    case 38: // Dreadnought Moth Spire
      return (
        <g>
          <polygon points="6,20 26,28 24,48 10,44" fill="#1D4ED8" stroke={INK} strokeWidth="2.4" />
          <polygon points="58,20 38,28 40,48 54,44" fill="#1D4ED8" stroke={INK} strokeWidth="2.4" />
          <rect x="24" y="18" width="16" height="36" rx="3" fill="#1E3A8A" stroke={INK} strokeWidth="2.6" />
          <polygon points="32,5 39,14 32,23 25,14" fill="#93C5FD" stroke={INK} strokeWidth="2.2" />
          <circle cx="16" cy="31" r="3.5" fill="#BFDBFE" />
          <circle cx="48" cy="31" r="3.5" fill="#BFDBFE" />
        </g>
      );

    case 39: // Monarch Stag-Beetle Citadel
      return (
        <g>
          <rect x="14" y="24" width="36" height="30" rx="3" fill="#B45309" stroke={INK} strokeWidth="2.8" />
          <path d="M18 24 L10 8 L20 12 L24 20" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <path d="M46 24 L54 8 L44 12 L40 20" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <polygon points="32,6 39,15 32,24 25,15" fill="#FEF08A" stroke={INK} strokeWidth="2.2" />
          <rect x="22" y="33" width="20" height="14" rx="2" fill={INK} />
          <rect x="26" y="36" width="4" height="7" rx="1" fill="#FDE047" />
          <rect x="34" y="36" width="4" height="7" rx="1" fill="#FDE047" />
        </g>
      );

    case 40: // Abyssal Wyrm Sanctum
      return (
        <g>
          <rect x="10" y="38" width="44" height="16" rx="3" fill="#4C0519" stroke={INK} strokeWidth="2.8" />
          <polygon points="10,36 16,12 22,36" fill="#BE123C" stroke={INK} strokeWidth="2.2" />
          <polygon points="42,36 48,12 54,36" fill="#BE123C" stroke={INK} strokeWidth="2.2" />
          <polygon points="32,7 44,24 32,41 20,24" fill="#F43F5E" stroke={INK} strokeWidth="2.6" />
          <polygon points="32,14 38,24 32,34 26,24" fill="#FDA4AF" />
        </g>
      );

    // === 3 SUPPORT AURA UNITS ===
    case 43: // Sonic Clover Totem
      return (
        <g>
          <rect x="14" y="45" width="36" height="11" rx="2" fill="#7A698E" stroke={INK} strokeWidth="2.8" />
          <rect x="23" y="22" width="18" height="24" rx="2" fill="#C88D48" stroke={INK} strokeWidth="2.8" />
          <path d="M23 32 L14 27 M41 34 L50 28" stroke="#C88D48" strokeWidth="4" strokeLinecap="round" />
          <rect x="9" y="20" width="9" height="9" rx="1.5" fill="#4ADE80" stroke={INK} strokeWidth="2.2" />
          <rect x="46" y="21" width="9" height="9" rx="1.5" fill="#4ADE80" stroke={INK} strokeWidth="2.2" />
          <rect x="27" y="29" width="3.2" height="9" rx="1" fill={INK} />
          <rect x="34" y="29" width="3.2" height="9" rx="1" fill={INK} />
          <path d="M22 22 L32 8 L42 22 Z" fill="none" stroke="#C88D48" strokeWidth="5" strokeLinejoin="round" />
          <path d="M22 22 L32 8 L42 22 Z" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <polygon points="32,12 37,19 32,26 27,19" fill="#E879F9" stroke={INK} strokeWidth="1.8" />
        </g>
      );

    case 44: // Amber Sun-Fern Beacon
      return (
        <g>
          <rect x="14" y="46" width="36" height="10" rx="2" fill="#78350F" stroke={INK} strokeWidth="2.6" />
          <rect x="24" y="22" width="16" height="24" rx="2" fill="#D97706" stroke={INK} strokeWidth="2.6" />
          <polygon points="6,24 23,20 23,35" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <polygon points="58,24 41,20 41,35" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          <rect x="27" y="28" width="3.2" height="8" rx="1" fill="#FEF08A" />
          <rect x="33.8" y="28" width="3.2" height="8" rx="1" fill="#FEF08A" />
          <polygon points="32,5 39,14 32,22 25,14" fill="#FDE047" stroke={INK} strokeWidth="2.2" />
        </g>
      );

    case 45: // Chrono Bluebell Spire
    default:
      return (
        <g>
          <rect x="14" y="46" width="36" height="10" rx="2" fill="#1E1B4B" stroke={INK} strokeWidth="2.6" />
          <rect x="26" y="18" width="12" height="28" rx="2" fill="#4338CA" stroke={INK} strokeWidth="2.6" />
          <polygon points="10,33 17,22 24,33" fill="#6366F1" stroke={INK} strokeWidth="2" />
          <polygon points="40,33 47,22 54,33" fill="#6366F1" stroke={INK} strokeWidth="2" />
          <ellipse cx="32" cy="14" rx="17" ry="4.5" fill="none" stroke="#C7D2FE" strokeWidth="2.6" />
          <polygon points="32,5 38,14 32,23 26,14" fill="#38BDF8" stroke={INK} strokeWidth="2.2" />
        </g>
      );
  }
}

export const UnitSpriteIcon: React.FC<{ unitId: number; size?: number }> = ({
  unitId,
  size = 44,
}) => {
  const unit = UNIT_MAP[unitId];
  if (!unit) return null;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
      {renderUnitBody(unit)}
    </svg>
  );
};

export const PetSpriteIcon: React.FC<{ petId: string; size?: number }> = ({
  petId,
  size = 40,
}) => {
  const pet = PET_MAP[petId];
  if (!pet) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 drop-shadow-sm">
      <rect x="10" y="14" width="44" height="38" rx="9" fill={pet.color} stroke={INK} strokeWidth="3" />
      <rect x="25" y="7" width="14" height="7" rx="2" fill={pet.accentColor} stroke={INK} strokeWidth="2.2" />
      <rect x="22" y="25" width="4" height="10" rx="1" fill={INK} />
      <rect x="38" y="25" width="4" height="10" rx="1" fill={INK} />
      <rect x="26" y="40" width="12" height="3.5" rx="1.5" fill={INK} />
    </svg>
  );
};
