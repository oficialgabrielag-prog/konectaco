import React from 'react';
import { Award } from 'lucide-react';
import { Profile, Organization } from '../types';
import { RealVerificationSealIcon, RealOrgShieldCrestIcon } from './RealisticIcons';

interface UserBadgeProps {
  profile?: Partial<Profile> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showPlan?: boolean;
  showLabel?: boolean;
  className?: string;
}

/**
 * Checks whether personal verification is currently active and unexpired.
 */
export function isUserVerified(profile?: Partial<Profile> | null): boolean {
  if (!profile) return false;
  const isFlagged = Boolean(profile.is_verified || profile.badge_type === 'verified');
  if (!isFlagged) return false;

  if (profile.verified_until) {
    const expiry = new Date(profile.verified_until).getTime();
    if (!isNaN(expiry) && expiry <= Date.now()) {
      return false; // Expired
    }
  }
  return true;
}

/**
 * Checks whether organization verification is currently active and unexpired.
 */
export function isOrgVerified(organization?: Partial<Organization> | null): boolean {
  if (!organization) return false;
  const isFlagged = Boolean(
    organization.verification_status === 'verified' ||
    organization.verified === true
  );
  if (!isFlagged) return false;

  if (organization.verified_until) {
    const expiry = new Date(organization.verified_until).getTime();
    if (!isNaN(expiry) && expiry <= Date.now()) {
      return false; // Expired
    }
  }
  return true;
}

export const UserBadge: React.FC<UserBadgeProps> = ({
  profile,
  size = 'sm',
  showPlan = false,
  showLabel = false,
  className = ''
}) => {
  const verified = isUserVerified(profile);
  const planName = profile?.active_plan_name;

  if (!verified && (!showPlan || !planName)) {
    return null;
  }

  const sizeConfig = {
    xs: { iconPx: 15, text: 'text-[10px]', pad: 'px-1.5 py-0.5' },
    sm: { iconPx: 17, text: 'text-[11px]', pad: 'px-2 py-0.5' },
    md: { iconPx: 20, text: 'text-xs', pad: 'px-2 py-0.5' },
    lg: { iconPx: 24, text: 'text-sm', pad: 'px-2.5 py-1' }
  }[size];

  const expiryText = profile?.verified_until
    ? ` (Válido até ${new Date(profile.verified_until).toLocaleDateString('pt-AO')})`
    : '';

  return (
    <span className={`inline-flex items-center gap-1 shrink-0 align-middle ${className}`}>
      {verified && (
        <span
          title={`Conta Pessoal Verificada${expiryText}`}
          className={`inline-flex items-center gap-1 shrink-0 ${
            showLabel
              ? `rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-bold ${sizeConfig.pad} ${sizeConfig.text}`
              : ''
          }`}
        >
          <RealVerificationSealIcon size={sizeConfig.iconPx} className="drop-shadow-[0_1px_2px_rgba(29,99,237,0.28)]" />
          {showLabel && <span>Verificado</span>}
          {!showLabel && <span className="sr-only">Conta Pessoal Verificada</span>}
        </span>
      )}

      {showPlan && planName && (
        <span
          title={`Plano Ativo: ${planName}`}
          className={`inline-flex items-center gap-1 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 font-black border border-amber-500/25 ${sizeConfig.text} ${sizeConfig.pad}`}
        >
          <Award className="w-2.5 h-2.5" />
          <span>{planName}</span>
        </span>
      )}
    </span>
  );
};

interface OrgBadgeProps {
  organization?: Partial<Organization> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export const OrgBadge: React.FC<OrgBadgeProps> = ({
  organization,
  size = 'sm',
  showLabel = false,
  className = ''
}) => {
  const verified = isOrgVerified(organization);

  if (!verified) {
    return null;
  }

  const sizeConfig = {
    xs: { iconPx: 15, text: 'text-[10px]', pad: 'px-1.5 py-0.5' },
    sm: { iconPx: 17, text: 'text-[11px]', pad: 'px-2 py-0.5' },
    md: { iconPx: 20, text: 'text-xs', pad: 'px-2.5 py-0.5' },
    lg: { iconPx: 24, text: 'text-sm', pad: 'px-3 py-1' }
  }[size];

  const expiryText = organization?.verified_until
    ? ` (Válido até ${new Date(organization.verified_until).toLocaleDateString('pt-AO')})`
    : '';

  return (
    <span
      title={`Organização Institucional Verificada${expiryText}`}
      className={`inline-flex items-center gap-1 shrink-0 align-middle ${
        showLabel
          ? `rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-bold shadow-xs ${sizeConfig.text} ${sizeConfig.pad}`
          : ''
      } ${className}`}
    >
      <RealOrgShieldCrestIcon size={sizeConfig.iconPx} className="drop-shadow-[0_1px_2px_rgba(184,118,7,0.3)]" />
      {showLabel ? (
        <span>Instituição Oficial</span>
      ) : (
        <span className="sr-only">Verificada</span>
      )}
    </span>
  );
};
