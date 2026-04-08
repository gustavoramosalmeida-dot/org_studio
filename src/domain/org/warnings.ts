/**
 * Warnings estruturados do domain (validação e buildTree).
 * Códigos fechados para padronizar UI (overlay dev, export log).
 * Meta: apenas ids e pequenos arrays — não carregar objetos gigantes.
 */

export type OrgWarningCode =
  | "DUPLICATE_ID"
  | "ORPHAN_MANAGER"
  | "CYCLE_DETECTED";

export type OrgWarningMeta =
  | { id: string }
  | { personId: string; managerId: string }
  | { path: string[]; cycleStart: string };

export type OrgWarning = {
  code: OrgWarningCode;
  message: string;
  meta?: OrgWarningMeta;
};

export function warn(
  code: OrgWarningCode,
  message: string,
  meta?: OrgWarningMeta
): OrgWarning {
  return { code, message, meta };
}
