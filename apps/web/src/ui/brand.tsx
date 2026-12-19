import { APP_NAME } from "@whoswiser/shared";
import logo from "../../../../brand/wordmark.svg";
import owl from "../../../../brand/owl.webp";

export const wordmark = () => <img className="wordmark" src={logo} width={988} height={178} alt={APP_NAME} draggable={false} />;

export const mascot = () => <span className="owl" aria-hidden="true">
  <img src={owl} alt="" draggable={false} /><i/><i/><i/>
</span>;
