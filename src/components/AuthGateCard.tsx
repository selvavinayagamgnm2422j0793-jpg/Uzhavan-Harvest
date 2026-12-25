import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface AuthGateCardProps {
  title: string;
  description: string;
  onSignIn: () => void | Promise<void>;
}

export const AuthGateCard: React.FC<AuthGateCardProps> = ({
  title,
  description,
  onSignIn,
}) => {
  return (
    <div className="max-w-lg mx-auto my-12 bg-white border border-[#E3E6DF] rounded-xl p-8 space-y-5 text-center shadow-sm">
      <div className="w-11 h-11 rounded-full bg-[#EAF2EC] text-[#1E5631] flex items-center justify-center mx-auto">
        <ShieldCheck className="w-5 h-5" />
      </div>
      <div className="space-y-2">
        <h2 className="font-display text-2xl font-semibold text-[#18221B]">{title}</h2>
        <p className="text-sm text-[#56635A] leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        onClick={() => void onSignIn()}
        className="w-full py-2.5 px-5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] transition-colors cursor-pointer"
      >
        Sign in to continue
      </button>
    </div>
  );
};
