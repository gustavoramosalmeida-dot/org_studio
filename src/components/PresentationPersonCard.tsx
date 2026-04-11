import { Avatar } from "./Avatar.js";

const cardClassDefault =
  "rounded-xl border border-brq-border bg-brq-card px-3 py-2 shadow-sm w-[220px] min-h-[90px] flex flex-col justify-center";

/** Visão de time — grade: dimensão fixa, texto com line-clamp (export PPT não usa). */
const cardClassTeamMemberGrid =
  "rounded-xl border border-brq-border bg-brq-card px-3 py-2 shadow-sm box-border h-[156px] w-full flex flex-col justify-center overflow-hidden";

export type PresentationPersonCardProps = {
  /** Id do nó no organograma (snapshot). */
  exportNodeId: string;
  /** Identidade Graph para foto (UPN/mail/GUID). */
  photoId: string;
  name: string;
  jobTitle?: string;
  department?: string;
  avatarSize?: number;
  showPhoto?: boolean;
  /** Export: cache após warmup; data URL no `<img>`. UI (visão de time): `direct` como `OrgCard`. */
  photoStrategy?: "direct" | "prefetch";
  pptPrefetchEpoch?: number;
  /** Igual ao `OrgCard` / board: lazy na lista; export PPT usa eager. */
  loading?: "eager" | "lazy";
  /**
   * `teamMemberGrid`: cards iguais na grade da visão de time (altura/largura fixas + truncagem).
   * Default: slide PPT / card solto.
   */
  layout?: "default" | "teamMemberGrid";
};

/**
 * Card de pessoa alinhado ao slide de exportação PPT (mesmas classes e Avatar).
 * Usado no `OrgPptExportRenderer` e na página web de visão de time.
 */
export function PresentationPersonCard({
  exportNodeId,
  photoId,
  name,
  jobTitle,
  department,
  avatarSize = 56,
  showPhoto = true,
  photoStrategy = "prefetch",
  pptPrefetchEpoch = 0,
  loading = "eager",
  layout = "default",
}: PresentationPersonCardProps) {
  const teamGrid = layout === "teamMemberGrid";

  /** PPT `prefetch`: warmup no App usa `96x96` — manter para bater no cache. UI `direct`: igual ao `OrgCard`. */
  const photoSize =
    photoStrategy === "prefetch"
      ? "96x96"
      : avatarSize >= 64
        ? "96x96"
        : "48x48";

  const cardClass = teamGrid ? cardClassTeamMemberGrid : cardClassDefault;

  const rowClass = teamGrid
    ? "flex h-full min-h-0 items-center gap-2"
    : "flex items-start gap-2";

  const textColClass = teamGrid
    ? "min-w-0 flex-1 min-h-0 flex flex-col justify-center gap-0.5 overflow-hidden"
    : "min-w-0 flex-1";

  const nameClass = teamGrid
    ? "font-semibold text-brq-text text-sm leading-snug line-clamp-2 break-words"
    : "font-semibold text-brq-text text-sm leading-tight";

  const jobClass = teamGrid
    ? "text-xs text-gray-700 line-clamp-2 leading-snug break-words"
    : "text-xs text-gray-700 mt-0.5";

  const deptClass = teamGrid
    ? "text-xs text-gray-500 line-clamp-1 leading-tight break-words"
    : "text-xs text-gray-500";

  return (
    <div
      className={cardClass}
      data-export-person-id={exportNodeId}
      data-export-photo-identity={photoId}
    >
      <div className={rowClass}>
        <Avatar
          className={teamGrid ? "shrink-0" : undefined}
          id={photoId}
          name={name}
          size={avatarSize}
          photoSize={photoSize}
          showPhoto={showPhoto}
          loading={loading}
          photoStrategy={photoStrategy}
          pptPrefetchEpoch={pptPrefetchEpoch}
        />
        <div className={textColClass}>
          <div className={nameClass} title={teamGrid ? name : undefined}>
            {name}
          </div>
          {jobTitle ? (
            <div className={jobClass} title={teamGrid ? jobTitle : undefined}>
              {jobTitle}
            </div>
          ) : null}
          {department ? (
            <div className={deptClass} title={teamGrid ? department : undefined}>
              {department}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
