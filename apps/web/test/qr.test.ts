import { expect, it } from "vitest";
import qrcode from "qrcode-generator";
import { invitationQR } from "../src/room/qr";

it.each(["https://whoswiser.com", "https://whoswiser.eagerpatch.workers.dev"])(
  "keeps five white modules around the entire invitation for %s", origin => {
    const url = origin + "/play/ABC456";
    const matrix = qrcode(0, "M");
    matrix.addData(url);
    matrix.make();
    // The logical screen size in the GIF header includes both margins.
    const data = invitationQR(url);
    const header = atob(data.slice(data.indexOf(",") + 1));
    const size = (offset: number) => header.charCodeAt(offset) | header.charCodeAt(offset + 1) << 8;
    expect(size(6)).toBe(size(8));
    expect(size(6) / 8 - matrix.getModuleCount()).toBe(10);
  },
);
