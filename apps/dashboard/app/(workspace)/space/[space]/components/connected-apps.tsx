import { Suspense } from 'react';
import { RetryButton, StatePanel } from '../../../../../components/ui';
import { relativeTime } from '../../../../../lib/inbox-model.mjs';
import type { AccessData } from '../../../../../lib/server/access';
import { EndAccessButton } from './end-access-button';

type Props = { space: string } & Pick<AccessData, 'apps' | 'ownAppsOnly' | 'canDisconnect' | 'now'>;

/** The apps that signed in to this space. It shows recorded connections only, not whether an app is online. */
export function ConnectedApps(props: Props) {
  const { ownAppsOnly } = props;
  return (
    <section
      aria-labelledby="connected-apps-h"
      className="lm-soft lm-brief-panel space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="connected-apps-h" tabIndex={-1} className="font-heading text-[var(--text)] outline-none">Connected apps</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {ownAppsOnly ? 'The apps you connected to this space through the sign-in page.' : 'Apps that people connected to this space through the sign-in page.'}{' '}
            Agents that use a key are not in this list.
          </p>
        </div>
        <a
          href="https://logmem.si/connect"
          className="inline-flex min-h-[44px] items-center text-sm text-[var(--link)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
        >
          Open the setup guide
        </a>
      </div>
      {/* The storage of the sign-ins is separate, so a slow one delays only this list. */}
      <Suspense fallback={<p role="status" className="text-sm text-[var(--text-muted)]">Reading the connected apps…</p>}>
        <AppList {...props} />
      </Suspense>
    </section>
  );
}

async function AppList({ space, apps: reading, ownAppsOnly, canDisconnect, now }: Props) {
  const apps = await reading;
  return (
    <>
      {apps === null ? (
        <StatePanel
          variant="error"
          title="Connected apps could not be read right now."
          detail="An app may be connected although none is listed here."
          action={<RetryButton />}
        />
      ) : apps.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">
          {ownAppsOnly ? 'You have not connected an app to this space.' : 'Nobody has connected an app to this space through the sign-in page.'} The setup guide shows how to connect one.
        </p>
      ) : (
        <ul className="lm-list lm-list-short">
          {apps.map((app) => (
            <li key={app.id} className="lm-item items-center">
              {/* Some logos are black, so the tile stays white in every theme. */}
              {app.icon ? (
                <img src={app.icon} alt="" width={40} height={40} className="size-10 shrink-0 rounded-[11px] border border-[var(--border)] bg-white p-2" />
              ) : (
                <span aria-hidden="true" className="lm-agent-logo uppercase" data-size="lg">
                  {app.name.slice(0, 1)}
                </span>
              )}
              <div className="lm-item-main">
                <h3 className="lm-item-title">{app.name}</h3>
                <p className="lm-item-meta">
                  {app.agent ? `Agent ${app.agent}. ` : ''}
                  {app.connectedAt ? `Connected ${relativeTime(app.connectedAt, now)}.` : ''}
                </p>
              </div>
              <p className="ml-auto shrink-0 text-right text-[13px] text-[var(--text-muted)]">
                {app.state !== 'connected' ? (
                  <span className="block font-medium text-[var(--warning)]">{app.state === 'ended' ? 'Sign-in ended' : 'Lost access'}</span>
                ) : null}
                {app.usedAt ? `Last call ${relativeTime(app.usedAt, now)}` : 'No call recorded'}
              </p>
              {canDisconnect && (
                <EndAccessButton
                  space={space}
                  op="disconnect_app"
                  fields={{ fid: app.id }}
                  label="Disconnect"
                  name={app.name}
                  question="Every token of this connection stops at once. To use the app again, connect it again."
                  focusId="connected-apps-h"
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
