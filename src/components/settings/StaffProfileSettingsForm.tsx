"use client";

import { useEffect, useState, useTransition } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabaseClient";
import { updateStaffProfileSettings } from "@/app/actions/profileSelfSettings";
import { formatDisplayName } from "@/lib/formatDisplayName";
import { ProfileSelfSettingsFields } from "./ProfileSelfSettingsFields";
import { TeamSteckbriefFields } from "./TeamSteckbriefFields";

type StaffPortalRole =
  | "therapist"
  | "setter_closer"
  | "admin"
  | "teamlead"
  | "erstgespraechler";

type StaffProfileSettingsFormProps = {
  portalRole: StaffPortalRole;
  idPrefix: string;
  showBookingLinks?: boolean;
};

export function StaffProfileSettingsForm({
  portalRole,
  idPrefix,
  showBookingLinks = true,
}: StaffProfileSettingsFormProps) {
  const supabase = getSupabaseBrowserClient();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [zoomMeetingUrl, setZoomMeetingUrl] = useState("");
  const [calendlyUrl, setCalendlyUrl] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [teamTagline, setTeamTagline] = useState("");
  const [teamProfilePhotoUrl, setTeamProfilePhotoUrl] = useState("");
  const [therapySlotCapacity, setTherapySlotCapacity] = useState("");
  const [therapySlotNotes, setTherapySlotNotes] = useState("");
  const [suggestion, setSuggestion] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          setError("Nicht angemeldet.");
          return;
        }

        const { data, error: fetchError } = await supabase
          .from("profiles")
          .select(
            "role, first_name, last_name, date_of_birth, display_alias, phone_number, zoom_meeting_url, calendly_url, team_tagline, team_profile_photo_url, therapy_slot_capacity, therapy_slot_notes"
          )
          .eq("user_id", user.id)
          .maybeSingle();

        if (fetchError) throw fetchError;
        if (!data) {
          setError("Profil nicht gefunden.");
          return;
        }

        if (!cancelled) {
          setEmail(user.email ?? null);
          setDisplayName(data.display_alias ?? "");
          setPhoneNumber(data.phone_number ?? "");
          setZoomMeetingUrl(data.zoom_meeting_url ?? "");
          setCalendlyUrl(data.calendly_url ?? "");
          setFirstName(data.first_name ?? "");
          setLastName(data.last_name ?? "");
          setDateOfBirth(data.date_of_birth ?? "");
          setTeamTagline(data.team_tagline ?? "");
          setTeamProfilePhotoUrl(data.team_profile_photo_url ?? "");
          setTherapySlotCapacity(
            data.therapy_slot_capacity != null
              ? String(data.therapy_slot_capacity)
              : ""
          );
          setTherapySlotNotes(data.therapy_slot_notes ?? "");
          setSuggestion(
            formatDisplayName(data.first_name, data.last_name, user.email)
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Fehler beim Laden");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await updateStaffProfileSettings({
          displayName,
          phoneNumber,
          zoomMeetingUrl: showBookingLinks ? zoomMeetingUrl : null,
          calendlyUrl: showBookingLinks ? calendlyUrl : null,
          firstName,
          lastName,
          dateOfBirth,
          teamTagline,
          teamProfilePhotoUrl,
          therapySlotCapacity: therapySlotCapacity.trim()
            ? Number(therapySlotCapacity)
            : null,
          therapySlotNotes,
          portalRole,
        });
        setMessage("Gespeichert");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Fehler beim Speichern");
      }
    });
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-white/60">Profil wird geladen…</div>
    );
  }

  if (error && !displayName && !phoneNumber) {
    return (
      <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">
        {error}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-lg space-y-6">
      <ProfileSelfSettingsFields
        displayNameId={`${idPrefix}-display-name`}
        phoneId={`${idPrefix}-phone`}
        displayName={displayName}
        phoneNumber={phoneNumber}
        onDisplayNameChange={setDisplayName}
        onPhoneNumberChange={setPhoneNumber}
        displayNameSuggestion={suggestion}
        zoomMeetingUrl={zoomMeetingUrl}
        calendlyUrl={calendlyUrl}
        onZoomMeetingUrlChange={setZoomMeetingUrl}
        onCalendlyUrlChange={setCalendlyUrl}
        showBookingLinks={showBookingLinks}
      />

      <TeamSteckbriefFields
        idPrefix={`${idPrefix}-team`}
        email={email}
        firstName={firstName}
        lastName={lastName}
        dateOfBirth={dateOfBirth}
        teamTagline={teamTagline}
        teamProfilePhotoUrl={teamProfilePhotoUrl}
        onFirstNameChange={setFirstName}
        onLastNameChange={setLastName}
        onDateOfBirthChange={setDateOfBirth}
        onTeamTaglineChange={setTeamTagline}
        onTeamProfilePhotoUrlChange={setTeamProfilePhotoUrl}
        therapySlotCapacity={therapySlotCapacity}
        therapySlotNotes={therapySlotNotes}
        onTherapySlotCapacityChange={setTherapySlotCapacity}
        onTherapySlotNotesChange={setTherapySlotNotes}
      />

      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      {message ? <p className="text-sm text-[#63eca9]">{message}</p> : null}

      <button
        type="submit"
        disabled={isPending}
        className="rounded-full border border-[#63eca9]/50 bg-[#63eca9]/10 px-6 py-2.5 text-sm font-medium text-[#63eca9] transition-colors hover:bg-[#63eca9]/20 disabled:opacity-50"
      >
        {isPending ? "Wird gespeichert…" : "Speichern"}
      </button>
    </form>
  );
}