# mong-bo-ads · Firefox Add-ons

เลือกเผยแพร่แบบ On this site สำหรับ Firefox Desktop ภาษาหน้าร้าน English (US) หมวด Privacy & Security

## Summary

Automatically skip eligible YouTube ads and filter ads on sites you choose with EasyList and EasyList Thailand.

## Description

Choose where mong-bo-ads runs. On YouTube, it tries to click Skip as soon as the button is available and can speed up eligible ads by up to 16×.

To enable filtering on another site, open the toolbar icon and turn on protection for that site. The extension can block ad requests, hide ad banners, and prevent some pop-ups.

- Turn EasyList and EasyList Thailand on or off independently.
- Add custom rules and grant separate permissions for embedded video players.
- View statistics for the current tab and see when your filters were last checked and updated.

Your settings and statistics stay in Firefox on your device. When protection and at least one list are enabled, the extension checks both lists for updates about every 24 hours because they share filtering exceptions. Downloads come from easylist.to and cdn.jsdelivr.net.

Requires Firefox 140 or later on desktop. The interface is in Thai. Results vary by site and video player. If a video won't play, turn off protection for that site and reload the page.

## ภาพและคำบรรยาย

1. [popup.png](popup.png) — ตรวจสถานะการป้องกัน สถิติในแท็บ และเวลาอัปเดตรายการกรอง
2. [settings.png](settings.png) — เลือกรายการกรองและจัดการเว็บไซต์ที่อนุญาตให้เข้าถึง

## สำหรับผู้ส่ง

1. รัน `npm run package` จากโฟลเดอร์หลักหลังติดตั้ง dependency ด้วย `npm ci --ignore-scripts`
2. ที่ [Mozilla Developer Hub](https://addons.mozilla.org/developers/addon/submit/distribution) อัปโหลด `web-ext-artifacts/mong-bo-ads-0.1.0.zip` เป็นส่วนขยาย ใช้ไฟล์ที่ลงท้าย `-source.zip` ในช่องซอร์สโค้ดสำหรับผู้ตรวจ
3. ใช้ข้อความ [นโยบายความเป็นส่วนตัว](../PRIVACY.md) และ [บันทึกรุ่น](../RELEASE_NOTES.md) ในช่องที่เกี่ยวข้อง วาง [คำแนะนำผู้ตรวจ](REVIEWER.md) ในช่อง Notes to Reviewer
4. ตรวจคำประกาศการใช้ข้อมูลและสิทธิ์ เลือกใบอนุญาตโค้ดที่เจ้าของต้องการและตรวจเงื่อนไขการแจกจ่ายของส่วนประกอบภายนอกก่อนส่ง ใบอนุญาตข้อมูลตัวกรองอยู่ใน [NOTICE](../filters/NOTICE.txt)
