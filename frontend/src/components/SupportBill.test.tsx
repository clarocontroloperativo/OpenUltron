import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { PilotAbout, PilotButton } from './PhoneHud';
import { SupportBill, WAYS } from './SupportBill';

afterEach(() => vi.restoreAllMocks());

const banner = (timeZone: string) => {
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
  return renderToStaticMarkup(<SupportBill onClose={() => undefined}>{null}</SupportBill>);
};

it('asks for a chai in India and a coffee abroad, and never names an amount', () => {
  expect(banner('Asia/Kolkata')).toContain('<b>un chai</b>');
  expect(banner('America/New_York')).toContain('<b>un café</b>');
  expect(WAYS.usdt.treats).not.toContain('chai');
  for (const zone of ['Asia/Kolkata', 'America/New_York']) expect(banner(zone)).not.toMatch(/[₹$]|amount|monto/);
});

it('opens at every tap on Pilot, with the treat, the QR code and the button to start', () => {
  const pilot = (state: 'off' | 'ready') =>
    renderToStaticMarkup(
      <SupportBill title="Piloto es una función premium. Aquí la tienes gratis." onClose={() => undefined} foot={<PilotButton state={state} onStart={() => undefined} />}>
        <PilotAbout state={state} onRun={() => undefined} />
      </SupportBill>,
    );
  expect(pilot('ready')).toMatch(/función premium.*jv-treat.*support\/.*\.png.*Iniciar Piloto/s);
  expect(pilot('off')).toContain('Abrir ajustes de Android');
});
