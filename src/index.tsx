import React from 'react';
import { defineExtension, type ExtensionDashboardProps, type ExtensionWindowProps } from '@grove/sdk';
import { SurvivorsView } from './survivors/SurvivorsView';

export default defineExtension({
  id: 'survivors',
  DashboardView: () => (
    <div className="h-full w-full min-h-0 overflow-hidden bg-black">
      <SurvivorsView onClose={() => {}} standalone />
    </div>
  ),
  windows: {
    survivors: ({ host }: ExtensionWindowProps) => (
      <div className="h-full w-full min-h-0 overflow-hidden bg-black">
        <SurvivorsView onClose={() => void host.closeCurrentWindow()} standalone />
      </div>
    ),
  },
});
