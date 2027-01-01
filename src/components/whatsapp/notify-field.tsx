import { useT } from "#use-t";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { Switch } from "@/components/ui/switch";
import type { NotTold } from "@/lib/whatsapp/review-link";
import styles from "./notify-field.module.css";

/**
 * "Beri tahu penerobos lewat WhatsApp", on unless someone turns it off. When no message would go out anyway it says why,
 * in place of a switch that does nothing. `fix` is for admin, who can do something about it.
 */
export function NotifyField({ notTold, detail, fix, ...props }: { notTold: NotTold | null; detail: string; fix?: { href: string; label: string } } & Omit<ComponentProps<typeof Switch>, "label" | "detail">) {
  const t = useT();
  if (notTold === null) return <Switch label={t("Beri tahu penerobos lewat WhatsApp", "Tell the penerobos by WhatsApp")} detail={detail} {...props} />;
  const why: Record<NotTold, ReactNode> = {
    sending_off: t("Notifikasi WhatsApp sedang mati.", "WhatsApp notifications are off."),
    muted: t("Admin mematikan pesan ini.", "Admin has turned this message off."),
    no_phone: t("Belum ada nomor HP di akun penerobos.", "The account of the penerobos has no phone number yet."),
  };
  return (
    <div className={styles.untold}>
      <Icon name="cloud-off" />
      <p>
        <strong>{t("Penerobos tidak dapat pesan WhatsApp", "The penerobos gets no WhatsApp message")}</strong>
        <span className={styles.why}>
          {why[notTold]} {fix ? <Link href={fix.href}>{fix.label}</Link> : t("Kabari sendiri kalau perlu.", "Tell them yourself if needed.")}
        </span>
      </p>
    </div>
  );
}
