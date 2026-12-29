import { asRead } from "@/lib/whatsapp/messages";
import styles from "./message-bubble.module.css";

/** A message as the receiver reads it. */
export function MessageBubble({ body }: { body: string }) {
  const { text, closing } = asRead(body);
  return (
    <p className={styles.bubble} lang="id">
      {text}
      {closing && (
        <>
          {"\n\n"}
          <em>{closing}</em>
        </>
      )}
    </p>
  );
}
