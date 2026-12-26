# mong-bo-ads

## Build for Mozilla review

1. On Windows 10 (1803+) or 11, use the built-in `tar.exe`. On Debian or Ubuntu, install Info-ZIP with `sudo apt-get install zip`. On macOS use the bundled `zip`.
2. Install [Node.js](https://nodejs.org/en/download) 22.14 or later using the official installer or binary distribution, including npm 10 or later. Verify with `node -v` and `npm -v`. Tested on Windows with Node.js 26.15.1 and npm 11.21.3.
3. Extract the source ZIP into an empty directory. Open a terminal there, alongside `package.json`. Use Command Prompt on Windows.
4. Run `npm ci --ignore-scripts` to install the locked TypeScript compiler and Firefox types.
5. Run `npm run package` to compile, build filter data, test and package the extension. Compare the extracted contents of `web-ext-artifacts/mong-bo-ads-0.1.0.zip` with the submission. The development manifest in `dist` includes extra local test registrations. See [BUILD.md](BUILD.md) for details.

[นโยบายความเป็นส่วนตัว](PRIVACY.md) · [บันทึกการเปลี่ยนแปลง v0.1.0](RELEASE_NOTES.md)

ส่วนขยายสำหรับ Firefox Desktop 140 ขึ้นไป ช่วยข้ามโฆษณาวิดีโอ ซ่อนแบนเนอร์ และป้องกันแท็บเด้งหรือการเปลี่ยนหน้าไปยังปลายทางโฆษณาที่รู้จัก

- **YouTube** บนหน้า `/watch` ส่วนขยายจะพยายามกดข้าม เร่งความเร็ว หรือเลื่อนไปท้ายโฆษณาเมื่อผ่านเงื่อนไขตรวจสอบ
- **เว็บไซต์ทั่วไป** กดข้ามโฆษณาในตัวเล่น HTML5 ที่รองรับ และกรองคำขอ VAST/VMAP ตามกฎที่รวมไว้ในส่วนขยาย
- **สถิติและ Debug Log** ดูเหตุการณ์ล่าสุดในแท็บนั้นได้ การสั่งกดข้ามไม่ได้ยืนยันว่าโฆษณาจบแล้ว

เมื่อเปิดส่วนขยายและใช้รายการอย่างน้อยหนึ่งชุด ระบบตรวจ EasyList และ EasyList Thailand ทุก 24 ชั่วโมงจาก easylist.to และ cdn.jsdelivr.net โดยไม่ส่งคุกกี้หรือ URL ที่กำลังเปิด ทั้งสองรายการใช้ข้อยกเว้นร่วมกัน หากอัปเดตไม่สำเร็จ ระบบใช้กฎเดิมหรือกฎที่ติดมากับส่วนขยาย

## ติดตั้งชั่วคราว

ติดตั้ง Node.js พร้อม npm แล้วรันจากโฟลเดอร์โปรเจกต์

```sh
npm ci
npm run build
```

1. เปิด `about:debugging#/runtime/this-firefox` ใน Firefox
2. กด **Load Temporary Add-on** แล้วเลือก `dist/manifest.json`
3. รีเฟรชหน้าที่เปิดไว้ แล้วกดไอคอน **mong-bo-ads** ในเมนูส่วนขยาย

Firefox จะถอดส่วนขยายชั่วคราวเมื่อปิดเบราว์เซอร์ หากแก้โค้ด ให้รัน `npm run build` แล้วกด **Reload** ในหน้าเดิม

## เปิดใช้รายเว็บ

สำหรับเว็บทั่วไป ให้เปิดสวิตช์ข้างชื่อเว็บไซต์แล้วอนุญาตให้เข้าถึงเว็บนั้น หากวิดีโอฝังมาจากเว็บอื่น ให้เปิดเมนูส่วนขยายอีกครั้ง แล้วเลือกเฉพาะโดเมนตัวเล่นที่เชื่อถือได้ใน **โดเมน iframe บนเว็บนี้**

## กฎของฉันสำหรับเว็บนี้

ใช้กับเว็บทั่วไปที่เปิดสิทธิ์และ iframe ที่อนุญาต ยังไม่รองรับ YouTube ใส่กฎบรรทัดละหนึ่งรายการ แล้วกด **บันทึกและโหลดหน้าใหม่**

| กฎ | ผลลัพธ์ |
| --- | --- |
| `ads.example.com` | บล็อกคำขอทรัพยากรจากโดเมนนี้และโดเมนย่อย |
| `##.sponsor` | ซ่อนองค์ประกอบที่มีคลาส `sponsor` |
| `###promo` | ซ่อนองค์ประกอบที่มี ID `promo` |

ลบบรรทัดแล้วบันทึกอีกครั้งเพื่อยกเลิกกฎ การตั้งค่าและกฎส่วนตัวเก็บไว้ในเครื่อง

## ตั้งค่า

กดไอคอนปรับแต่งมุมขวาบนของ Popup เพื่อจัดการเว็บไซต์ ตัวเล่น iframe กฎส่วนตัว และเปิดปิด EasyList กับ EasyList Thailand แยกกัน สีของหน้าต่างเปลี่ยนตามธีม Firefox ไอคอนบนแถบเครื่องมือแสดงสถานะสวิตช์รวม

เปิด **โหมดวินิจฉัย** ในการตั้งค่า แล้วดู **ข้อมูลวินิจฉัย** ใน Popup เพื่ออ่านเหตุการณ์ล่าสุด 30 รายการต่อเว็บในแท็บนั้น โหมดนี้ปิดไว้ตั้งแต่เริ่มต้น

บนเว็บที่อนุญาต ระบบซ่อนพื้นที่โฆษณาตามกฎรายโดเมนจาก EasyList และ EasyList Thailand เฉพาะ class และ ID ที่สื่อถึงโฆษณา โดยเว้นกล่องที่มีวิดีโอ ฟอร์ม ปุ่ม หรือ iframe
