# VocaBase

Akademik İngilizce kelime defteri ve quiz platformu. YÖKDİL ve YDS sınavlarına hazırlık için kişisel kelime yönetimi.

## Özellikler

- Kullanıcı kaydı ve girişi (JWT + bcrypt)
- YÖKDİL ve YDS sınav hedefi seçimi ve en yakın ÖSYM sınavına geri sayım sayacı
- Özel bölümler oluşturma ve hazır akademik kelime/bağlaç paketleri
- Kelime kaydetme (İngilizce, Türkçe, örnek cümle, eş/zıt anlamlılar, notlar)
- Çoklu quiz modları (Çoktan Seçmeli, Flashcard, Eşleştirme, Yazım)
- Açık / koyu tema desteği

## Geliştirme (Yerel)

```bash
npm install
cp .env.example .env
# .env içine Supabase DATABASE_URL ve JWT_SECRET değerlerini ekleyin
npm run dev:full
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`

## Canlıya Alma (GitHub + Vercel + Supabase)

1. **Supabase:** Yeni proje oluşturun ve **Connect -> Transaction pooler** (port `6543`) bağlantı adresini alın.
   - İsterseniz `supabase/schema.sql` dosyasını SQL Editor'de çalıştırabilirsiniz (uygulama ilk istekte tabloları otomatik de oluşturur).
2. **Vercel:** GitHub reponuzu (`meryesil/vocabase`) Vercel'e bağlayın.
3. **Environment Variables (Vercel):**
   - `DATABASE_URL` = Supabase bağlantı adresiniz
   - `JWT_SECRET` = Güçlü rastgele bir anahtar
4. **Domain (`vocabase.com.tr`):** Vercel -> Settings -> Domains altından alan adınızı ekleyip DNS kayıtlarını alan adı firmanızda güncelleyin.

## Teknolojiler

- **Frontend:** Vue 3, Pinia, Vue Router, Vite
- **Backend:** Express 5 (Vercel Serverless Function `api/index.js` + yerel `server/index.js`), JWT, bcryptjs
- **Veritabanı:** PostgreSQL (`pg`, Supabase uyumlu)
