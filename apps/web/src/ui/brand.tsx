import { APP_NAME } from "@whoswiser/shared";
import owl from "../../../../brand/owl.webp";

export const wordmark = () => <span className="wordmark">{APP_NAME.slice(0, -1)}<span>{APP_NAME.slice(-1)}</span></span>;

export const mascot = () => <span className="owl" aria-hidden="true">
  <img src={owl} alt="" draggable={false} /><i/><i/><i/>
</span>;
