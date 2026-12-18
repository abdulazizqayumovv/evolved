# Evolved

Brauzerda o'ynaladigan 3D omon qolish o'yini: resurs yig'ish, qurol yasash, baza qurish, ov va jang.

## O'z kompyuteringda ishga tushirish

`start.bat` faylini ikki marta bos. Brauzer o'zi ochiladi. Qora oynani yopsang, sahifa beruvchi dastur to'xtaydi.
Internet kerak: 3D kutubxona (three.js) va o'yinchilarni tanishtiruvchi xizmat (PeerJS) internetdan olinadi.

## Do'stlar bilan o'ynash uchun internetga qo'yish (tekin)

O'yin hozir **https://evolved-ayf1.vercel.app** da turadi. Kod GitHub'da (abdulazizqayumovv/evolved), har bir `git push` dan keyin Vercel saytni o'zi yangilaydi.

O'yin faqat oddiy fayllardan iborat, server kerak emas. Saytga kerakli narsa: `index.html`, `style.css` va `js` papkasi.
Ularning nusxasi yonidagi `first-step-web` papkasida turadi. O'yinni o'zgartirsang, shu uchtasini qaytadan nusxala. Quyidagilardan biri yetadi:

1. **Netlify Drop** (eng osoni): https://app.netlify.com/drop sahifasiga `first-step-web` papkasini sudrab tashla. Havola beradi. Sayt o'zingniki bo'lib qolishi uchun tekin akkaunt och.
2. **GitHub Pages**: yangi ochiq (public) repozitoriy yarat, `first-step-web` ichidagi fayllarni yukla, keyin Settings → Pages → Branch: main.
3. **Cloudflare Pages**: Workers & Pages → Create → Pages → Upload assets.

Tekin manzil `nom.netlify.app` kabi bo'ladi. `.io` domeni esa har yili pullik.

## Tarmoq qanday ishlaydi (P2P)

- Dunyoga birinchi kirgan o'yinchi **host** bo'ladi: o'yin uning brauzerida hisoblanadi, boshqalar unga to'g'ridan-to'g'ri ulanadi.
- Host chiqib ketsa, navbatdagi o'yinchi dunyoni davom ettiradi.
- **Play online**: hamma uchun umumiy dunyo. 30 kishi to'lsa, keyingi dunyo ochiladi.
- **Single player, no bots**: faqat o'zing uchun orol, botlarsiz. Alohida saqlanadi, umumiy dunyodagi narsalaringga aralashmaydi.
- **World code**: do'stlar bir xil so'zni yozsa, o'z dunyosiga tushadi.

Cheklovlar:

- Ba'zi tarmoqlar (qattiq firewall, ayrim mobil internet) to'g'ridan-to'g'ri ulanishga yo'l qo'ymaydi. Bunday o'yinchi endi jimgina alohida dunyoga tushib qolmaydi: o'yin "ulanib bo'lmadi" deb aytadi, boshqa Wi-Fi yoki VPN'siz urinib ko'rish kerak.
- Kim bilan bir dunyodasan, Tab ro'yxatining tepasida ko'rinadi: dunyo kodi va oroldagilar soni.
- 30 kishida hostning internetidan soniyasiga taxminan 0,3 MB chiqish tezligi ketadi.
- Dunyo host brauzerida saqlanadi. Hamma chiqib ketsa, dunyo oxirgi host yoki so'nggi nusxani olgan o'yinchi qaytganda davom etadi. Baza doim turishi kerak bo'lsa, bitta kompyuterda o'yin oynasini ochiq qoldir.
- Sening narsalaring va joning o'z brauzeringda ham saqlanadi. Brauzer ma'lumotini tozalasang, o'chadi.
- Host o'z brauzeridagi o'yinni o'zgartirib aldashi mumkin. Bunga qarshi to'liq himoya faqat alohida server bilan bo'ladi.

## Boshqaruv

| Tugma | Vazifasi |
|---|---|
| W A S D, Shift, Space | yurish, yugurish, sakrash |
| Qayiqda eshkak (Paddle) bilan W S, A D | oldinga va orqaga eshish, burilish |
| Otda W, Shift, A D, S, Space | yo'rtish, chopish, burilish, to'xtash va orqaga yurish, sakrash. E bilan minasan va tushasan |
| Chap tugma | urish, otish, yeyish, joylashtirish (kamon: bosib tort, qo'yib yubor) |
| O'ng tugma | mushket va miltiq bilan nishonga olish; qurilish rejasi (Building plan) bilan bosib tursang, nima qurishni tanlaydigan dumaloq menyu ochiladi |
| E | ochish, meva va barg yig'ish, yerda yotgan narsani olish (ustidan yurib o'tsang, o'zi olinmaydi), tirik tovuq yoki xo'rozni tutish, daryo-ko'ldan suv ichish |
| Narvonda (ladder) W / S | W yuqoriga, S pastga olib boradi, qayoqqa qarashing ahamiyatsiz; tepada S bossang narvonga tushasan, Space qo'yib yuboradi |
| Tab | inventar, yasash, kiyim. Inventar yonida personajing turadi va boshini sichqoncha tomonga buradi |
| 1–6, g'ildirak | qo'ldagi narsa |
| R | o'qlash |
| Q | qo'ldagi narsani yerga tashlash; inventarda: sichqoncha ustida turgan narsani tashlash |
| Qurilish rejasi bilan chap tugma | yashil sharpa turgan joyda 1 soniya bosib tursang, bo'lak quriladi; narxi sumkadan olinadi |
| C | qurilish rejasi bilan: keyingi bo'lak |
| R | qayta o'qlash |
| Bolg'a bilan urish | bo'lak avval tuzaladi, keyin toshga, so'ng temirga aylanadi, faqat yetarli material bo'lsa. Bolg'a hech narsa qurmaydi |
| X | bolg'a: buzib olish |
| Inventarda ikki marta bosish | ovqatni yeydi (qo'ldagidek 1,1 soniyada); quti yoki sandiq ochiq bo'lsa, narsani u yoqqa yoki bu yoqqa o'tkazadi |
| T, M, Enter | qabila, xarita, chat |
| Chatda `/kill` | o'zingni o'ldirish, masalan biror joyda qotib qolsang |
| Xaritada bosish | belgi qo'yish; belgini bossang, o'chadi. Belgilar kompasda masofasi bilan ko'rinadi |
| Qulf (Lock), kodli qulf (Code lock) | qo'lga olib, o'z eshiging, sandig'ing yoki toolboxingga bos; kodli qulf 4 xonali kod so'raydi |
| Dinamit (Dynamite) | qo'lga olib, devor yoki eshikka bos va qoch: 8 soniyada portlaydi |

## Orolda nima bor

- Xarita shaxmat taxtasidek A1–H8 kataklarga bo'lingan. Katta orolning sharqida kichikroq ikkinchi orol bor, ularni yog'och ko'prik (dock) bog'laydi. Ba'zi joylar tekis va bo'sh, ba'zilari qalin o'rmon yoki rudaga boy. Daryo, ko'llar, 4 ta g'or, 5 ta xaroba, 6 ta kema qoldig'i va 12 ta buzuq mashina bor. G'orlar katta: ichida yursa bo'ladigan xonalari bor, ba'zilarida ikkinchi chiqish yo'li yoki tepasida teshik ham bor. Xarobalar va kemalar xaritada ko'rsatilmaydi, ularni o'zing topasan; g'orlar esa tog'lardek faqat kulrang tosh bo'lib ko'rinadi. Ularning yonida qutilar turadi: har birida 2 xil narsa. Bochkada 1–2 xil. To'pponcha taxminan 85 qutidan birida chiqadi, mushket esa faqat yasaladi.
- Kema qoldig'ini chopsa yog'och beradi. Daraxt qulaydi, to'nkasi qoladi va bir necha daqiqadan keyin qayta o'sadi. Eman qulaganda 8–14, palma 5–9 barg beradi; archa (pine) barg bermaydi.
- Kokosli palmani urganda ba'zan (15%) kokos tushadi, bitta palmadan ko'pi bilan 2 ta; qolgani palma qulaganda tushadi.
- Nayza, kamon, mushket va miltiqlar qo'lda bo'lmasa, odamning orqasiga bog'langan holda ko'rinadi (ko'pi bilan ikkitasi).
- **Suv ostida kislorod**: 45 soniyaga yetadi, kuch chizig'i ustida havorang chiziq bo'lib ko'rinadi. Tugasa, har soniya jon kamayadi. Suv yuzasida 3 soniyada to'ladi. Klaviaturaga tegmasang, suv seni tezroq yuqoriga ko'taradi.
- Dengizda baliqlar to'da bo'lib suzadi va oldingidan ko'p. Sayoz suv tubida dengiz o'tlari o'sadi va suv bilan chayqaladi.
- Qiyalikka chiqish biroz osonlashdi: unchalik tik bo'lmagan tepaliklarga endi bemalol chiqasan.
- Temir bolta daraxtni, temir cho'kich toshni taxminan 10 zarbada tugatadi, toshdan yasalganlari 15 zarba atrofida. Boshlang'ich tosh har zarbada 4 yog'och yoki 2–3 tosh beradi. Bolta toshdan hech narsa ololmaydi.
- Qurollar (pichoq, nayza, kamon, to'pponcha, mushket) faqat odam va hayvonga zarar yetkazadi: yog'och va tosh yig'maydi, bochka, quti va sandiqni sindirmaydi.
- O'lgan hayvondan go'sht olish uchun uni chopish kerak, E tugmasi hech narsa bermaydi.
- Rezavorlar (malina, ko'k rezavor, maymunjon): ochlik +1, chanqoq +4. Kokos: +3 va +8, taxminan har 4 palmadan birida bo'ladi: tagida yotadi yoki palma kesilganda tushadi. Tarvuz: +5 va +10.
- Xom go'sht jonni kamaytiradi, xom baliq ozgina qo'shadi, pishgani ancha ko'proq.
- **Baliq to'ri** (Fishing net): suv chetiga qo'yiladi, har 70 soniyada o'zi baliq tutadi, ko'pi bilan 8 ta.
- **Qayiq** (Boat, 250 yog'och, 6 arqon): chuqurroq suvga qo'yiladi, E bilan o'tiriladi va tushiladi, 3 kishi sig'adi. Haydash uchun qo'lda **eshkak** (Paddle, 40 yog'och, 1 arqon) kerak, ikki kishi eshsa tezroq yuradi. Qayiqqa qulf yo'q: uni hamma olib ketishi mumkin. Bir kishida ko'pi bilan 3 ta. Egasi uni bolg'a bilan X bosib yig'ib oladi.
- **Karavot** (Bed): o'lganingdan keyin o'z karavotingda uyg'onishni tanlashing mumkin, ko'pi bilan 5 ta.
- Och qolish va chanqash bor: ovqat, meva va daryo suvi yordam beradi. Dengiz suvi sho'r. Ochlik jonni kamaytiradi, lekin o'ldirmaydi.
- **Jon sekin tiklanadi**: oxirgi zarardan 8 soniya o'tgach, ochlik va chanqoq 45 dan yuqori bo'lsa 2 soniyada +1, pastroq bo'lsa 5 soniyada +1. Ochlik yoki chanqoq 0 bo'lsa tiklanmaydi.
- **Ot** (Horse): 14 tasi kichik to'da bo'lib yuradi. E bilan minasan, odamdan ikki baravarcha tez chopadi va panjaradan sakray oladi, chuqur suvda suzadi. Bir marta minilgan ot egarli bo'lib qoladi, qoldirgan joyingdan uzoqlashmaydi va dunyo bilan birga saqlanadi. Qulfi yo'q: uni hamma minib ketishi mumkin.
- **Yomg'ir** tasodifiy paytda boshlanadi va 2–5 daqiqa yog'adi. **Suv yig'gich** (Rain collector, 80 yog'och, 20 barg, 2 arqon) ochiq joyda yomg'irda to'ladi, E bilan ichasan: har safar chanqoq +25.
- **Balandlikdan yiqilish** jonni oladi: 3,6 metrgacha bepul, keyin har metr uchun 11,5. Taxminan 12 metrdan yiqilgan odam o'ladi. Suvga tushsang zarar yo'q. Juda tik qiyalikda turib bo'lmaydi, pastga sirg'alasan.
- To'ng'iz va ayiq yaqin kelgan o'yinchiga ham, botga ham hujum qiladi, lekin tosh, bochka, mashina yoki pol ustida turgan odamga yeta olmaydi. Chag'alay qo'ldagi yengil narsani (ovqat, o'q, arqon, pat va hokazo) olib qochadi.
- **Tovuq katagi** (Chicken coop, 140 yog'och, 3 arqon, 20 barg): tovuq va xo'rozni E bilan tutib, ichiga sol. Har tovuq 75 soniyada tuxum qo'yadi, juftlik bo'lsa 2 daqiqada bitta jo'ja chiqadi, ko'pi bilan 10 ta parranda. Tuxumni xom yoki pishirib yesa bo'ladi.
- **Pech** (Smelter) ruda eritadi va go'sht, tuxum pishiradi.
- Bir kun 24 daqiqa davom etadi.
- **Ekran**: pastki o'ng burchakda uchta dumaloq ko'rsatkich: jon (to'q qizil), ochlik (jigarrang), chanqoq (ko'k). Halqa qancha qolganini, o'rtadagi raqam aniq qiymatni ko'rsatadi. Kuch (energy) va o'tirish o'yindan olib tashlangan: xohlagancha yugurish va suzish mumkin. Suv ostida kislorod 6 katakli panel ustidagi ingichka ko'k chiziqda ko'rinadi.
- **Sozlamalar** (Settings) menyusida ovoz balandligi va grafika sifati (low, medium, high, ultra yoki auto) o'zgartiriladi.
- **Mash'al** (Torch): qo'lda olib yursang, atrofni yoritadi. O'z uyingning devoriga ham osib qo'ysa bo'ladi.
- **Machete**: zarari 21, keng to'g'ri tig'li pichoq. Yog'och va tosh yig'maydi.
- **Cho'l**: orolning g'arbida qum, barxanlar, tik qoyali tepaliklar (mesa), kaktuslar va vohada palmalar bor. Kaktusdan suvli et olinadi: chanqoq +5. Cho'lda oltingugurt va temir ko'proq.
- **Yo'llar**: eski asfalt yo'llar orolni kesib o'tadi, daryodan ko'tarma ustidan o'tadi. Yo'l ustiga uy qurib bo'lmaydi.
- **Tashlandiq yoqilg'i quyish shoxobchalari**: yo'l bo'yida 3 ta (2 tasi cho'lda), ichida qutilar va bochkalar bor.
- **Yo'l bo'yida bochkalar ko'p**: yolg'iz, sochilib yoki uyum bo'lib turadi, ba'zilari yonboshlab yotadi, ba'zilari bir-birining ustida. Pastdagisi sinsa, ustidagisi ham yiqilib sinadi. Ko'p mashinalarning orqasida ham bochka bor. Atrofida karton qutilar, shishalar, siniq shisha, bankalar, shinalar, paketlar, gazetalar va kanistrlar yotadi: bular faqat ko'rinish uchun, olib bo'lmaydi.
- **Miltiqlar** (hammasi bir xil patron, Rifle cartridge, otadi; avval workbench yonida scrap bilan bir marta o'rganasan, keyin o'lsang ham doim yasay olasan):
  - Lever-action rifle: zarari 30, 7 o'q, 120 scrap.
  - Bolt-action rifle: zarari 48, 5 o'q, o'zining 4x optikasi bor, 250 scrap.
  - Semi-auto carbine: zarari 27, 12 o'q, tez otadi, 300 scrap.
  - Assault rifle: zarari 21, 25 o'q, tugmani bosib tursang to'xtamay otadi (sekundiga ~9 ta), 450 scrap.
  - Sniper rifle: zarari 85, 4 o'q, 400 m gacha uradi, o'zining optikasi sichqoncha g'ildiragi bilan 2x dan 6x gacha kattalashtiradi, 600 scrap.
- **Optikalar**: 2x scope va 3x scope workbench'da yasaladi (birorta miltiqni o'rganganingda ochiladi). Sumkada optikani ikki marta bossang, qo'lingdagi (yoki birinchi bo'sh) miltiqqa o'rnatiladi; miltiqni ikki marta bossang, optika yechiladi. Optikali miltiq o'ng tugma bilan nishonga olinganda ekran qora doira ichida kattalashadi, burchakda necha marta kattalashgani yoziladi. Optika Lever-action, carbine va assault rifle'ga o'rnatiladi.
- **O'qlash** (R): magazinli miltiqlarda chap qo'l eski magazinni chiqarib tashlaydi va yangisini soladi, keyin zatvor yoki zatvor dastasi tortiladi; lever-action'da o'qlar bittalab yon teshikdan solinadi; mushket va to'pponchada porox solinib, shompol bilan uriladi. Har bir harakatning o'z ovozi bor.
- Otliq bo'lganda ham otish mumkin: o'zing mingan otning boshi nishonni to'smaydi.
- **Zirh** (eng zaifidan eng kuchlisiga): charm (leather), yog'och, zanjirli (chainmail), temir va temir-charm (Iron-leather). Temir-charm qalin charm ustiga parchinlab qoqilgan kichik temir plastinkalardan iborat: to'liq to'plam zararni 60% kamaytiradi, tezlikni atigi 5% sekinlatadi va issiq tutadi. Workbench yonida charm, temir va po'lat bilan yasaladi. Ritsar zirhi o'yindan olib tashlandi; eski saqlanganlarda u o'zi temir-charmga aylanadi.
- **Sumka o'zgarishi**: biror narsa olsang, sarflasang, yesang yoki tashlasang, xarita ostida "+4 Wood" (yashil) yoki "-1 Catfish" (qizil) ko'rinadi.
- **Yo'l belgilari va temir bochkalar** yo'l bo'yida turadi, qurol bo'lmagan har qanday narsa bilan sindiriladi. Temir bochkadan doim temir parchalari (Scrap metal), ba'zan tishli g'ildirak (Gears), prujina (Springs), temir quvur, temir yoki o'q chiqadi. Yo'l belgisidan temir quvur (Metal tube) va temir taxta (Metal sign) olinadi.
- **Recycler** faqat yoqilg'i quyish shoxobchalarida turadi: har birida bittadan, tashqarida, garajning yon devoriga taqab qo'yilgan. Uni yasab bo'lmaydi. U hech kimniki emas: hamma ishlata oladi, lekin hech kim buza olmaydi va olib keta olmaydi. Ichiga qo'yilgan narsani boshqalar ham olishi mumkin. Yoqilg'isiz ishlaydi. Temir quvur 5 soniyada 3 scrap va 1 temirga, temir taxta 5 scrap ga aylanadi. Scrap keyinchalik o'yin puli bo'ladi.
- G'orlar har xil shaklda, bittasi tog'dek katta.

## Dev cheatlar (faqat o'zing uchun)

Loyiha papkasidagi `dev-key.txt` faylida maxfiy kalit bor (u GitHub'ga yuklanmaydi). Undagi `!dev ...` qatorini o'yindagi chatga bir marta yoz, shu brauzer eslab qoladi. Keyin:

| Tugma | Vazifasi |
|---|---|
| F2 | noclip: devorlardan o'tib, qaragan tomonga uchish; Space yuqoriga, Ctrl pastga |
| F3 | tezlik: 1x → 2x → 4x |
| F4 | jon, ochlik, chanqoq, kuch va kislorodni to'ldirish |

`!dev off` kalitni shu brauzerdan o'chiradi. Kalitsiz hech kim bu tugmalarni ishlata olmaydi: host har safar imzoni tekshiradi.

## Uy va raid qoidalari

- **Qurilish rejasi** (Building plan, 10 yog'och, 5 barg) bilan quriladi: poydevor, devor, deraza, eshik o'rni, shift, zina, panjara, darvoza, eshik, narvon va toolbox. O'ng tugmani bosib tursang, rasmlari bor dumaloq menyu ochiladi: sichqonchani rasmga qarat va qo'yib yubor. Tepadagi qizil X bekor qiladi. Toolbox, narvon, panjara va darvoza endi alohida yasalmaydi, reja bilan quriladi.
- Devorni devor ustiga ham qursa bo'ladi, shift (ceiling) shart emas: qurilish rejasi bilan devorning tepasiga qarasang, keyingi qavat devori shu yerda ko'rinadi. Ostidagi devor buzilsa, ustidagilar ham qulaydi.
- Begona uyning devori, eshigi, poli va shiftini faqat dinamit buzadi. Yog'och devorga 1 ta, toshga 3 ta, temirga 5 ta dinamit ketadi.
- O'zing ochgan toolbox hududida istalgan bo'lakni asbob yoki musht bilan buzib tashlay olasan (bolg'a buzmaydi, u kuchaytiradi): to'xtamay ursang, har zarba oldingisidan 2 barobar kuchli (musht bilan yog'och devor 7 zarbada, tosh va temir 9 zarbada; temir bolta bilan 4, 6 va 7 zarbada). 1,5 soniya to'xtasang yoki boshqa narsaga ursang, yana boshidan boshlanadi. Qurollar va o'qlar buzmaydi.
- **Toolbox**: atrofidagi 20 metrda faqat uni ochganlar qura oladi. Unga qulf o'rnat. Ichiga yog'och, tosh va temir solib tur: har o'yin kunida (24 daqiqa) har bo'lak narxining 8 foizini oladi. Material tugasa yoki toolbox umuman bo'lmasa, yog'och 4, tosh 8, temir 12 o'yin kunida yemiriladi. Yangi bo'lak 24 daqiqa o'zi turadi. Bu faqat kimdir dunyoda o'ynayotganda hisoblanadi.
- **Kodli qulf**: kodni bilgan odam bir marta yozadi va keyin ochaveradi. Qabiladoshlar ham kodni yozishi kerak. 4 marta xato qilsa, 1 daqiqa kutadi.
- **Panjara** (Fence, 30 yog'ochga 2 ta) uchma-uch ulanadi va yer qiyaligiga moslashadi. **Darvoza** (Gate, 40 yog'och, 1 arqon) E bilan ochiladi, unga qulf o'rnatsa bo'ladi.
- **Narvon** (Ladder): har qanday devorga osiladi, lekin birovning toolboxi qo'riqlagan joyga osilmaydi.
- Dinamit: 40 porox, 2 po'lat, 3 arqon, ish stoli (workbench) yonida yasaladi.
- Qulfsiz eshik va sandiqni hamma ocha oladi. Qulflisini faqat egasi va qabilasi ochadi. Ichkaridan eshik doim ochiladi.
- Uy ichidagi va qulflangan sandiqni buzib bo'lmaydi. Tashqaridagi qulfsiz sandiqni bolta yoki cho'kich bilan buzsa bo'ladi.
- Botlarning uyi yo'q. Har bir bot tasodifiy narsalar bilan tug'iladi: tasodifiy qurol, zirhining bir qismi va cho'ntagida yog'och, tosh, ovqat, arqon, temir, o'q va boshqalar. Seni ko'rsa (30 metrgacha, oldida bo'lsang yoki 6 metrdan yaqin bo'lsang, oramizda devor bo'lmasa) hujum qiladi. Bitta o'yinchiga bir vaqtda ko'pi bilan 2 ta bot hujum qiladi, yangi tug'ilgan o'yinchiga esa birinchi 15 soniya tegmaydi. O'ldirsang, cho'ntagidagi hamma narsa va ba'zan quroli yoki zirhi tushadi. Eski saqlangan dunyolardagi bot uylari o'chib ketadi.
- O'yindan chiqsang, personajing 1 daqiqa yerda yotadi va uni o'ldirib narsalarini olish mumkin. Keyin yo'qoladi. Qaytsang, o'sha joyda turasan.

## O'yinni o'zgartirish

Deyarli barcha raqamlar `js/shared/defs.js` ichida: qurol zarari, kiyim himoyasi, retseptlar, hayvonlar, katak (`COOP`), to'r (`NET`), toolbox (`TOOLBOX`), ochlik (`NEEDS`), qayiq (`BOAT`), ot (`HORSE`), yomg'ir (`RAIN`), suv yig'gich (`COLLECTOR`), yiqilish (`FALL`), bochka va qutidagi narsalar (`BARREL`, `CRATE`), botlar soni (`POPULATION`), botlar mahorati (`BOT`), dinamit kuchi (`BLAST`), soch va soqollar ro'yxati (`HAIRS`, `BEARDS`).
O'zgartirgandan keyin `http://localhost:8080/tests.html` ni och: u qoidalarni va botlar bilan jang natijasini tekshiradi.

| Papka | Ichida |
|---|---|
| `js/shared` | raqamlar, orol, qurilish qoidalari |
| `js/host` | o'yinning o'zi: jang, hayvonlar, botlar |
| `js/net.js` | P2P ulanish, host almashishi |
| `js/client` | 3D grafika, interfeys, ovoz |
