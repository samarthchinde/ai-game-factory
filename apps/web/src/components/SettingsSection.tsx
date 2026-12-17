import type { ReactNode } from 'react';

export interface SettingsSectionProps {
  title: string;
  subtitle: string;
  action?: ReactNode;
  children: ReactNode;
}

export function SettingsSection({ title, subtitle, action, children }: SettingsSectionProps) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{title}</h2>
          <p className="panel-subtitle">{subtitle}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

