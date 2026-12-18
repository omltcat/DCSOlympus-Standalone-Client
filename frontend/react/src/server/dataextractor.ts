import { LatLng } from "leaflet";
import { Ammo, Contact, DrawingArgument, GeneralSettings, Offset, Radio, TACAN } from "../interfaces";

export class DataExtractor {
  #seekPosition = 0;
  #dataview: DataView;
  #decoder: TextDecoder;
  #buffer: ArrayBuffer;

  constructor(buffer: ArrayBuffer) {
    this.#buffer = buffer;
    this.#dataview = new DataView(this.#buffer);
    this.#decoder = new TextDecoder("utf-8");
  }

  setSeekPosition(seekPosition: number) {
    this.#seekPosition = seekPosition;
  }

  getSeekPosition() {
    return this.#seekPosition;
  }

  extractBool() {
    const value = this.#dataview.getUint8(this.#seekPosition);
    this.#seekPosition += 1;
    return value > 0;
  }

  extractUInt8() {
    const value = this.#dataview.getUint8(this.#seekPosition);
    this.#seekPosition += 1;
    return value;
  }

  extractUInt16() {
    const value = this.#dataview.getUint16(this.#seekPosition, true);
    this.#seekPosition += 2;
    return value;
  }

  extractUInt32() {
    const value = this.#dataview.getUint32(this.#seekPosition, true);
    this.#seekPosition += 4;
    return value;
  }

  extractUInt64() {
    const value = this.#dataview.getBigUint64(this.#seekPosition, true);
    this.#seekPosition += 8;
    return value;
  }

  extractFloat64() {
    const value = this.#dataview.getFloat64(this.#seekPosition, true);
    this.#seekPosition += 8;
    return value;
  }

  extractLatLng() {
    let latlng = new LatLng(this.extractFloat64(), this.extractFloat64(), this.extractFloat64());
    let threshold = this.extractFloat64();
    return latlng;
  }

  extractFromBitmask(bitmask: number, position: number) {
    return ((bitmask >> position) & 1) > 0;
  }

  /**
   * @param length Fixed field width in bytes, or omit to read the packet's length prefix.
   * @returns UTF-8 text up to the first zero byte, excluding unused field storage.
   */
  extractString(length?: number) {
    const width = length ?? this.extractUInt16();
    const field = new Uint8Array(this.#buffer, this.#seekPosition, width);
    this.#seekPosition += width;

    // The terminator is a byte offset. Decoded Chinese text has fewer characters than bytes.
    const end = field.indexOf(0);
    const text = end === -1 ? field : field.subarray(0, end);
    if (length !== undefined && end === width - 1) {
      // A full C string may end mid-character. Discard the incomplete sequence with
      // this one-use decoder so it cannot spill into the next packet field.
      return new TextDecoder("utf-8").decode(text, { stream: true }).trim();
    }
    return this.#decoder.decode(text).trim();
  }

  extractChar() {
    return this.extractString(1);
  }

  extractTACAN() {
    const value: TACAN = {
      isOn: this.extractBool(),
      channel: this.extractUInt8(),
      XY: this.extractChar(),
      callsign: this.extractString(4),
    };
    return value;
  }

  extractRadio() {
    const value: Radio = {
      frequency: this.extractUInt32(),
      callsign: this.extractUInt8(),
      callsignNumber: this.extractUInt8(),
    };
    return value;
  }

  extractDrawingArgument() {
    const value: DrawingArgument = {
      argument: this.extractUInt32(),
      value: this.extractFloat64(),
    };
    return value;
  }

  extractGeneralSettings() {
    const value: GeneralSettings = {
      prohibitJettison: this.extractBool(),
      prohibitAA: this.extractBool(),
      prohibitAG: this.extractBool(),
      prohibitAfterburner: this.extractBool(),
      prohibitAirWpn: this.extractBool(),
    };
    return value;
  }

  extractAmmo() {
    const value: Ammo[] = [];
    const size = this.extractUInt16();
    for (let idx = 0; idx < size; idx++) {
      value.push({
        quantity: this.extractUInt16(),
        name: this.extractString(33),
        guidance: this.extractUInt8(),
        category: this.extractUInt8(),
        missileCategory: this.extractUInt8(),
      });
    }
    return value;
  }

  extractContacts() {
    const value: Contact[] = [];
    const size = this.extractUInt16();
    for (let idx = 0; idx < size; idx++) {
      value.push({
        ID: this.extractUInt32(),
        detectionMethod: this.extractUInt8(),
      });
    }
    return value;
  }

  extractActivePath() {
    const value: LatLng[] = [];
    const size = this.extractUInt16();
    for (let idx = 0; idx < size; idx++) {
      value.push(this.extractLatLng());
    }
    return value;
  }

  extractOffset() {
    const value: Offset = {
      x: this.extractFloat64(),
      y: this.extractFloat64(),
      z: this.extractFloat64(),
    };
    return value;
  }

  extractDrawingArguments() {
    const value: DrawingArgument[] = [];
    const size = this.extractUInt16();
    for (let idx = 0; idx < size; idx++) {
      value.push(this.extractDrawingArgument());
    }
    return value;
  }
}
