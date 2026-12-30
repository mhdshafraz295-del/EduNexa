import React from 'react';
import CommunityWorkspace from '../../components/community/CommunityWorkspace';
import { Users } from 'lucide-react';

export default function CommunityPage() {
  return (
    <div className="-mx-4 sm:-mx-6 md:mx-0 flex flex-col md:h-[calc(100vh-90px)] md:overflow-hidden md:space-y-3">
      <div className="hidden md:flex items-center justify-between gap-3 shrink-0 px-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 truncate">
              Community Groups &amp; Stories
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Noticeboards, batch groups, alumni circles, 48-hour stories, and moderation approvals
            </p>
          </div>
        </div>
      </div>

      <CommunityWorkspace portalRole="ADMIN" fillParent />
    </div>
  );
}
