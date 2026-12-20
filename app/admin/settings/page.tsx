'use client';

import { useState, useEffect } from 'react';
import { Label, Switch, toast } from '@/components/AdminUI';
import { Button } from '@/components/Button';
import { SiteBadge } from '@/components/SiteBadge';
import { Spinner } from '@/components/Spinner';
import { type SystemSetting, getSystemSettings, updateSystemSetting } from '@/lib/admin/data';

export default function AdminSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [notificationEmail, setNotificationEmail] = useState('');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [newContactAlert, setNewContactAlert] = useState(true);
  const [newDiagnosisAlert, setNewDiagnosisAlert] = useState(true);
  const [newAppointmentAlert, setNewAppointmentAlert] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const settings = await getSystemSettings();
        const emailSetting = settings.find((s) => s.settingKey === 'notification_email');
        const emailEnabled = settings.find((s) => s.settingKey === 'email_notifications_enabled');
        const contactAlert = settings.find((s) => s.settingKey === 'new_contact_alert');
        const diagnosisAlert = settings.find((s) => s.settingKey === 'new_diagnosis_alert');
        const appointmentAlert = settings.find((s) => s.settingKey === 'new_appointment_alert');

        if (emailSetting) setNotificationEmail(emailSetting.settingValue);
        if (emailEnabled) setEmailNotifications(emailEnabled.settingValue === 'true');
        if (contactAlert) setNewContactAlert(contactAlert.settingValue === 'true');
        if (diagnosisAlert) setNewDiagnosisAlert(diagnosisAlert.settingValue === 'true');
        if (appointmentAlert) setNewAppointmentAlert(appointmentAlert.settingValue === 'true');
      } catch (err) {
        console.error('設定の読み込みに失敗:', err);
        setLoadError(true); // 読めていない内容で上書きしないよう、保存を止める
      }
      setLoading(false);
    }
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateSystemSetting('notification_email', notificationEmail),
        updateSystemSetting('email_notifications_enabled', String(emailNotifications)),
        updateSystemSetting('new_contact_alert', String(newContactAlert)),
        updateSystemSetting('new_diagnosis_alert', String(newDiagnosisAlert)),
        updateSystemSetting('new_appointment_alert', String(newAppointmentAlert)),
      ]);
      toast.success('設定を保存しました');
    } catch (err) {
      toast.error('設定の保存に失敗しました');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  const toggles: [string, string, boolean, (on: boolean) => void][] = [
    ['メールで知らせる', '切ると、雨漏りのお知らせは全部止まります', emailNotifications, setEmailNotifications],
    ['AI診断', 'AI診断が終わった時', newDiagnosisAlert, setNewDiagnosisAlert],
    ['お問い合わせ', 'お問い合わせフォームから届いた時', newContactAlert, setNewContactAlert],
    ['現地調査の予約', '予約が入った時', newAppointmentAlert, setNewAppointmentAlert],
  ];
  const card = 'rounded-lg border border-slate-200 bg-white p-5';

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">設定</h1>
      <p className="mb-5 text-sm text-slate-600">新しい受付をメールで知らせる設定です。</p>
      {loadError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">今の設定を読み込めませんでした。画面を開き直してください。</p>}

      <div className="space-y-5">
        <section className={card}>
          <SiteBadge site="amamori" />
          <h2 className="mt-2 text-base font-bold text-slate-900">雨漏りのお知らせ</h2>
          <div className="mt-4">
            <Label htmlFor="notificationEmail">お知らせを受け取るメールアドレス</Label>
            <input id="notificationEmail" type="email" value={notificationEmail} onChange={(e) => setNotificationEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-4 py-2" />
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {toggles.map(([label, text, on, set]) => (
              <div key={label} className="flex items-center justify-between gap-4 py-3">
                <div><p className="text-sm font-bold text-slate-900">{label}</p><p className="text-sm text-slate-600">{text}</p></div>
                <Switch label={`雨漏り：${label}`} checked={on} onCheckedChange={set} />
              </div>
            ))}
          </div>
          <Button variant="primary" className="mt-3 w-full" onClick={handleSave} disabled={saving || loadError}>{saving ? '保存中...' : '雨漏りの設定を保存'}</Button>
        </section>

        <section className={card}>
          <div className="flex flex-wrap gap-1.5"><SiteBadge site="rescue48" /><SiteBadge site="mitsumori" /></div>
          <h2 className="mt-2 text-base font-bold text-slate-900">退去修繕・見積チェックのお知らせ</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">新しい受付を5分ごとに確かめて、info@loki-drone.com に届けています。連絡を希望する方は、件名に【連絡希望】が付きます。この画面では変えられません。</p>
        </section>

        <section className={card}>
          <div className="flex flex-wrap gap-1.5"><SiteBadge site="amamori" /><SiteBadge site="rescue48" /><SiteBadge site="mitsumori" /></div>
          <h2 className="mt-2 text-base font-bold text-slate-900">ログイン</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">3サイトとも同じメールアドレスとパスワードです。パスワードは、パソコンのデスクトップにある「管理画面のパスワード変更」で変えられます。3サイト分が一度に変わります。</p>
        </section>
      </div>
    </div>
  );
}
