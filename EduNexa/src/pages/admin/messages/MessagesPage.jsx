import React from 'react';
import MessagingWorkspace from '../../../components/messaging/MessagingWorkspace';

export default function MessagesPage() {
  return (
    <div className="flex-1 min-h-0 h-full flex flex-col overflow-hidden">
      <MessagingWorkspace portalRole="ADMIN" fillParent />
    </div>
  );
}
