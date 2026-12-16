"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addLeadChannel, setterCreateClient } from "@/app/setter/actions";
import type { LeadChannelOption } from "@/lib/leadChannels";

export type StaffOption = { user_id: string; label: string };

type Props = {
  egOptions: StaffOption[];
  therapistOptions: StaffOption[];
  channels: LeadChannelOption[];
  /** Wenn EG den Lead anlegt: vorausgewählt */
  defaultEgUserId?: string | null;
  /** Meine Leads: Erstgesprächler ist fest der angemeldete Nutzer */
  lockEg?: boolean;
  /** Therapeut vorausgewählt → Lead wird sofort Klient */
  defaultTherapistUserId?: string | null;
  /** Nach Erfolg: Fallback-Liste (z. B. /therapist/leads) */
  cancelHref?: string;
  /**
   * Detail-URL nach Anlage.
   * Default: Setter-Akte. Therapeuten brauchen z. B. /therapist/clients/:id
   */
  resolveDetailHref?: (clientId: string, asClient: boolean) => string;
};

export function SetterCreateClientForm({
  egOptions,
  therapistOptions,
  channels,
  defaultEgUserId = null,
  lockEg = false,
  defaultTherapistUserId = null,
  cancelHref = "/setter/leads",
  resolveDetailHref,
}: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [problems, setProblems] = useState("");
  const [sideNote, setSideNote] = useState("");
  const [setterName, setSetterName] = useState("");
  const [channelOptions, setChannelOptions] = useState(channels);
  const [leadChannel, setLeadChannel] = useState(channels[0]?.slug ?? "bark");
  const [addingChannel, setAddingChannel] = useState(false);
  const [newChannel, setNewChannel] = useState("");
  const [channelError, setChannelError] = useState<string | null>(null);
  const [channelPending, startChannel] = useTransition();
  const [egUserId, setEgUserId] = useState(defaultEgUserId ?? "");
  const [therapistUserId, setTherapistUserId] = useState(
    defaultTherapistUserId ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await setterCreateClient({
        email,
        password: password.trim() || undefined,
        firstName,
        lastName,
        phone,
        address,
        problems,
        sideNote,
        leadChannel,
        setterName,
        erstgespraechlerUserId: (lockEg ? defaultEgUserId : egUserId) || null,
        therapistUserId: therapistUserId || null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.clientId) {
        const href =
          resolveDetailHref?.(result.clientId, result.asClient) ??
          `/setter/users/${result.clientId.toLowerCase()}`;
        router.push(href);
      } else {
        router.push(cancelHref);
      }
    });
  };

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-2xl space-y-6">
      <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/60">
        Ohne Therapeut bleibt es ein{" "}
        <strong className="text-white/80">Lead</strong>. Mit Therapeut wird
        sofort ein <strong className="text-white/80">Klient</strong> angelegt
        und erscheint unter „Meine Klienten“. Erstgesprächler-Zuweisung steuert
        nur die EG-Listen.
      </p>

      <section className="space-y-4">
        <h2 className="text-sm font-medium text-white/70">Person</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs text-white/50">Vorname</label>
            <input
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-white/50">Nachname</label>
            <input
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs text-white/50">E-Mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-white/50">Telefon</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-xs text-white/50">Adresse</label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs text-white/50">
            Start-Passwort (optional, sonst automatisch)
          </label>
          <input
            type="text"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Leer lassen = Temp-Passwort"
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-medium text-white/70">Kanal &amp; Notizen</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs text-white/50">Kanal</label>
            <div className="flex gap-2">
              <select
                value={leadChannel}
                onChange={(e) => setLeadChannel(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
              >
                {channelOptions.map((ch) => (
                  <option key={ch.slug} value={ch.slug}>
                    {ch.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Kanal hinzufügen"
                title="Kanal hinzufügen"
                onClick={() => {
                  setAddingChannel((v) => !v);
                  setChannelError(null);
                }}
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#63eca9] text-lg font-semibold leading-none text-black"
              >
                +
              </button>
            </div>
            {addingChannel ? (
              <div className="mt-2 flex gap-2">
                <input
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value)}
                  placeholder="z. B. Empfehlung"
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  disabled={channelPending || newChannel.trim().length < 2}
                  onClick={() => {
                    setChannelError(null);
                    startChannel(async () => {
                      const result = await addLeadChannel(newChannel);
                      if (!result.ok) {
                        setChannelError(result.error);
                        return;
                      }
                      setChannelOptions((prev) =>
                        prev.some((c) => c.slug === result.slug)
                          ? prev
                          : [...prev, { slug: result.slug, label: result.label }]
                      );
                      setLeadChannel(result.slug);
                      setNewChannel("");
                      setAddingChannel(false);
                    });
                  }}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm text-white disabled:opacity-40"
                >
                  {channelPending ? "…" : "Speichern"}
                </button>
              </div>
            ) : null}
            {channelError ? (
              <p className="mt-1 text-xs text-red-300">{channelError}</p>
            ) : null}
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-white/50">
              Setter-Name (optional)
            </label>
            <input
              value={setterName}
              onChange={(e) => setSetterName(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-xs text-white/50">
            Probleme / Anliegen
          </label>
          <textarea
            value={problems}
            onChange={(e) => setProblems(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs text-white/50">Side Note</label>
          <textarea
            value={sideNote}
            onChange={(e) => setSideNote(e.target.value)}
            rows={2}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-medium text-white/70">Zuweisung</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs text-white/50">
              Erstgesprächler
            </label>
            {lockEg ? (
              <p className="rounded-lg border border-[#63eca9]/30 bg-[#63eca9]/10 px-3 py-2 text-sm text-[#63eca9]">
                Wird dir automatisch zugewiesen
              </p>
            ) : (
              <select
                value={egUserId}
                onChange={(e) => setEgUserId(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
              >
                <option value="">— Keiner —</option>
                {egOptions.map((o) => (
                  <option key={o.user_id} value={o.user_id}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-white/50">
              Therapeut (→ wandelt in Klient um)
            </label>
            <select
              value={therapistUserId}
              onChange={(e) => setTherapistUserId(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
            >
              <option value="">— Keiner (bleibt Lead) —</option>
              {therapistOptions.map((o) => (
                <option key={o.user_id} value={o.user_id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {error ? <p className="text-sm text-red-300">{error}</p> : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-[#63eca9] px-6 py-2.5 text-sm font-medium text-black disabled:opacity-50"
        >
          {pending
            ? "Wird angelegt…"
            : therapistUserId
              ? "Lead anlegen & als Klient zuweisen"
              : "Lead anlegen"}
        </button>
      </div>
    </form>
  );
}
