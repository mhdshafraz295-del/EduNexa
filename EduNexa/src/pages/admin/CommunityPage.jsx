import React from 'react';
import CommunityWorkspace from '../../components/community/CommunityWorkspace';

export default function CommunityPage() {
  return (
    <div className="flex-1 min-h-0 h-full flex flex-col overflow-hidden">
      <CommunityWorkspace portalRole="ADMIN" fillParent />
    </div>
  );
}
