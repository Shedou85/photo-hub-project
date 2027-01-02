<?php
// backend/helpers/mail-texts.php
//
// Texts of the automated emails. {collection} is the collection name, {name} the recipient,
// {date} the last day of the link.
// The Lithuanian greeting has no name, because a name would need the vocative case.

const MAIL_COMMON_TEXTS = [
    'lt' => [
        'greeting'      => 'Sveiki,',
        'greetingNamed' => 'Sveiki,',
        'linkHint'      => 'Jei mygtukas neveikia, nukopijuokite šią nuorodą į naršyklę:',
        'automated'     => 'Tai automatinis „PixelForge“ (pixelforge.pro) laiškas. Turite klausimų? Tiesiog atsakykite į šį laišką.',
        'rights'        => 'Visos teisės saugomos.',
    ],
    'en' => [
        'greeting'      => 'Hello,',
        'greetingNamed' => 'Hello {name},',
        'linkHint'      => 'If the button above does not work, copy and paste this URL into your browser:',
        'automated'     => 'This is an automated message from PixelForge (pixelforge.pro). Questions? Just reply to this email.',
        'rights'        => 'All rights reserved.',
    ],
    'ru' => [
        'greeting'      => 'Здравствуйте!',
        'greetingNamed' => 'Здравствуйте, {name}!',
        'linkHint'      => 'Если кнопка не работает, скопируйте эту ссылку в браузер:',
        'automated'     => 'Это автоматическое письмо от PixelForge (pixelforge.pro). Есть вопросы? Просто ответьте на это письмо.',
        'rights'        => 'Все права защищены.',
    ],
];

// 'note' is optional
const MAIL_TEXTS = [
    'passwordReset' => [
        'lt' => [
            'subject' => 'Pakeiskite „PixelForge“ slaptažodį',
            'title'   => 'Slaptažodžio keitimas',
            'body'    => 'Gavome prašymą pakeisti jūsų „PixelForge“ paskyros slaptažodį. Paspauskite mygtuką ir susikurkite naują. Nuoroda galioja 1 valandą, ją galima panaudoti tik vieną kartą.',
            'button'  => 'Pakeisti slaptažodį',
            'note'    => 'Jei slaptažodžio keisti neprašėte, nieko daryti nereikia: jis liks toks pat, o jūsų paskyra saugi.',
        ],
        'en' => [
            'subject' => 'Reset your PixelForge password',
            'title'   => 'Reset your password',
            'body'    => 'We received a request to reset the password for your PixelForge account. Click the button below to choose a new password. This link is valid for 1 hour and can only be used once.',
            'button'  => 'Reset Password',
            'note'    => 'If you did not request a password reset, no action is needed. Your password will remain unchanged and your account is secure.',
        ],
        'ru' => [
            'subject' => 'Смена пароля PixelForge',
            'title'   => 'Смена пароля',
            'body'    => 'Мы получили запрос на смену пароля вашего аккаунта PixelForge. Нажмите кнопку ниже и придумайте новый пароль. Ссылка действует 1 час, использовать её можно только один раз.',
            'button'  => 'Сменить пароль',
            'note'    => 'Если вы не запрашивали смену пароля, ничего делать не нужно: пароль останется прежним, а ваш аккаунт в безопасности.',
        ],
    ],
    'verification' => [
        'lt' => [
            'subject' => 'Patvirtinkite „PixelForge“ paskyrą',
            'title'   => 'Patvirtinkite el. paštą',
            'body'    => 'Ačiū, kad užsiregistravote „PixelForge“! Kad galėtumėte naudotis paskyra, paspauskite mygtuką ir patvirtinkite savo el. pašto adresą. Nuoroda galioja 24 valandas.',
            'button'  => 'Patvirtinti el. paštą',
            'note'    => 'Jei „PixelForge“ paskyros nekūrėte, į šį laišką nekreipkite dėmesio: paskyra nebus aktyvuota.',
        ],
        'en' => [
            'subject' => 'Verify your PixelForge account',
            'title'   => 'Verify your email',
            'body'    => 'Thanks for signing up for PixelForge! To start using your account, please verify your email address by clicking the button below. This link is valid for 24 hours.',
            'button'  => 'Verify Email',
            'note'    => 'If you did not create a PixelForge account, you can safely ignore this email. No account will be activated.',
        ],
        'ru' => [
            'subject' => 'Подтвердите аккаунт PixelForge',
            'title'   => 'Подтвердите email',
            'body'    => 'Спасибо за регистрацию в PixelForge! Чтобы начать пользоваться аккаунтом, нажмите кнопку ниже и подтвердите свой email. Ссылка действует 24 часа.',
            'button'  => 'Подтвердить email',
            'note'    => 'Если вы не создавали аккаунт PixelForge, просто не обращайте внимания на это письмо: аккаунт не будет активирован.',
        ],
    ],
    'selectionReady' => [
        'lt' => [
            'subject' => 'Jūsų galerija paruošta: {collection}',
            'title'   => 'Jūsų galerija paruošta',
            'body'    => 'Nuotraukų galerija „{collection}“ paruošta. Peržiūrėkite nuotraukas ir išsirinkite labiausiai patikusias.',
            'button'  => 'Atidaryti galeriją',
        ],
        'en' => [
            'subject' => 'Your gallery is ready: {collection}',
            'title'   => 'Your gallery is ready',
            'body'    => 'Your photo gallery “{collection}” is ready. Browse your photos and select your favorites.',
            'button'  => 'View Gallery',
        ],
        'ru' => [
            'subject' => 'Ваша галерея готова: {collection}',
            'title'   => 'Ваша галерея готова',
            'body'    => 'Фотогалерея «{collection}» готова. Просмотрите фотографии и выберите те, которые понравились больше всего.',
            'button'  => 'Открыть галерею',
        ],
    ],
    'selectionsSubmitted' => [
        'lt' => [
            'subject' => 'Klientas išsirinko nuotraukas: {collection}',
            'title'   => 'Klientas išsirinko nuotraukas',
            'body'    => 'Klientas pateikė savo pasirinkimus kolekcijoje „{collection}“. Peržiūrėkite juos ir paruoškite galutines nuotraukas.',
            'button'  => 'Peržiūrėti pasirinkimus',
        ],
        'en' => [
            'subject' => 'Selections submitted: {collection}',
            'title'   => 'Selections submitted',
            'body'    => 'Your client has submitted their photo selections for “{collection}”. Review them in your dashboard and prepare the edited finals.',
            'button'  => 'Review Selections',
        ],
        'ru' => [
            'subject' => 'Клиент выбрал фотографии: {collection}',
            'title'   => 'Клиент выбрал фотографии',
            'body'    => 'Клиент отправил свой выбор в коллекции «{collection}». Просмотрите его и подготовьте готовые фотографии.',
            'button'  => 'Посмотреть выбор',
        ],
    ],
    'deliveryReady' => [
        'lt' => [
            'subject' => 'Jūsų nuotraukos paruoštos: {collection}',
            'title'   => 'Jūsų nuotraukos paruoštos',
            'body'    => 'Nuotraukos iš „{collection}“ paruoštos. Paspauskite mygtuką, kad jas peržiūrėtumėte ir atsisiųstumėte.',
            'button'  => 'Atsisiųsti nuotraukas',
        ],
        'en' => [
            'subject' => 'Your photos are ready: {collection}',
            'title'   => 'Your photos are ready',
            'body'    => 'Your photos from “{collection}” are ready for download. Click the button below to view and download your photos.',
            'button'  => 'Download Photos',
        ],
        'ru' => [
            'subject' => 'Ваши фотографии готовы: {collection}',
            'title'   => 'Ваши фотографии готовы',
            'body'    => 'Фотографии из «{collection}» готовы. Нажмите кнопку ниже, чтобы посмотреть и скачать их.',
            'button'  => 'Скачать фотографии',
        ],
    ],
    'selectionExpiring' => [
        'lt' => [
            'subject' => 'Nepamirškite išsirinkti nuotraukų: {collection}',
            'title'   => 'Nepamirškite išsirinkti nuotraukų',
            'body'    => 'Galerija „{collection}“ dar laukia jūsų pasirinkimų. Paskutinė diena, kai nuoroda veiks: {date}. Išsirinkite nuotraukas ir pateikite savo pasirinkimą iki tol.',
            'button'  => 'Atidaryti galeriją',
        ],
        'en' => [
            'subject' => 'Remember to select your photos: {collection}',
            'title'   => 'Remember to select your photos',
            'body'    => 'Your gallery “{collection}” is still waiting for your selection. The last day the link works: {date}. Please select your photos and submit them by then.',
            'button'  => 'View Gallery',
        ],
        'ru' => [
            'subject' => 'Не забудьте выбрать фотографии: {collection}',
            'title'   => 'Не забудьте выбрать фотографии',
            'body'    => 'Галерея «{collection}» всё ещё ждёт вашего выбора. Последний день, когда ссылка работает: {date}. Выберите фотографии и отправьте свой выбор до этого срока.',
            'button'  => 'Открыть галерею',
        ],
    ],
    'deliveryExpiring' => [
        'lt' => [
            'subject' => 'Nepamirškite atsisiųsti nuotraukų: {collection}',
            'title'   => 'Nepamirškite atsisiųsti nuotraukų',
            'body'    => 'Jūsų nuotraukos iš „{collection}“ dar neatsisiųstos. Paskutinė diena, kai nuoroda veiks: {date}. Atsisiųskite nuotraukas ir išsaugokite jas savo kompiuteryje ar telefone.',
            'button'  => 'Atsisiųsti nuotraukas',
        ],
        'en' => [
            'subject' => 'Remember to download your photos: {collection}',
            'title'   => 'Remember to download your photos',
            'body'    => 'Your photos from “{collection}” have not been downloaded yet. The last day the link works: {date}. Please download your photos and save them on your computer or phone.',
            'button'  => 'Download Photos',
        ],
        'ru' => [
            'subject' => 'Не забудьте скачать фотографии: {collection}',
            'title'   => 'Не забудьте скачать фотографии',
            'body'    => 'Ваши фотографии из «{collection}» ещё не скачаны. Последний день, когда ссылка работает: {date}. Скачайте фотографии и сохраните их на компьютере или телефоне.',
            'button'  => 'Скачать фотографии',
        ],
    ],
    'clientNotSelected' => [
        'lt' => [
            'subject' => 'Klientas dar neišsirinko nuotraukų: {collection}',
            'title'   => 'Klientas dar neišsirinko nuotraukų',
            'body'    => 'Klientas dar nepateikė pasirinkimų kolekcijoje „{collection}“. Paskutinė diena, kai nuoroda veiks: {date}. Jei klientui reikia daugiau laiko, kolekcijos puslapyje nustatykite vėlesnę datą.',
            'button'  => 'Atidaryti kolekciją',
        ],
        'en' => [
            'subject' => 'The client has not chosen photos yet: {collection}',
            'title'   => 'The client has not chosen photos yet',
            'body'    => 'Your client has not submitted a selection for “{collection}” yet. The last day the link works: {date}. If the client needs more time, set a later date on the collection page.',
            'button'  => 'View Collection',
        ],
        'ru' => [
            'subject' => 'Клиент ещё не выбрал фотографии: {collection}',
            'title'   => 'Клиент ещё не выбрал фотографии',
            'body'    => 'Клиент ещё не отправил свой выбор в коллекции «{collection}». Последний день, когда ссылка работает: {date}. Если клиенту нужно больше времени, укажите более позднюю дату на странице коллекции.',
            'button'  => 'Открыть коллекцию',
        ],
    ],
    'clientNotDownloaded' => [
        'lt' => [
            'subject' => 'Klientas dar neatsisiuntė nuotraukų: {collection}',
            'title'   => 'Klientas dar neatsisiuntė nuotraukų',
            'body'    => 'Klientas dar neatsisiuntė nuotraukų iš kolekcijos „{collection}“. Paskutinė diena, kai nuoroda veiks: {date}. Jei klientui reikia daugiau laiko, kolekcijos puslapyje nustatykite vėlesnę datą.',
            'button'  => 'Atidaryti kolekciją',
        ],
        'en' => [
            'subject' => 'The client has not downloaded the photos: {collection}',
            'title'   => 'The client has not downloaded the photos',
            'body'    => 'Your client has not downloaded the photos from “{collection}” yet. The last day the link works: {date}. If the client needs more time, set a later date on the collection page.',
            'button'  => 'View Collection',
        ],
        'ru' => [
            'subject' => 'Клиент ещё не скачал фотографии: {collection}',
            'title'   => 'Клиент ещё не скачал фотографии',
            'body'    => 'Клиент ещё не скачал фотографии из коллекции «{collection}». Последний день, когда ссылка работает: {date}. Если клиенту нужно больше времени, укажите более позднюю дату на странице коллекции.',
            'button'  => 'Открыть коллекцию',
        ],
    ],
    'photosDownloaded' => [
        'lt' => [
            'subject' => 'Klientas atsisiuntė nuotraukas: {collection}',
            'title'   => 'Klientas atsisiuntė nuotraukas',
            'body'    => 'Klientas atsisiuntė nuotraukas iš kolekcijos „{collection}“.',
            'button'  => 'Atidaryti kolekciją',
        ],
        'en' => [
            'subject' => 'Photos downloaded: {collection}',
            'title'   => 'Photos downloaded',
            'body'    => 'Your client has downloaded photos from “{collection}”.',
            'button'  => 'View Collection',
        ],
        'ru' => [
            'subject' => 'Клиент скачал фотографии: {collection}',
            'title'   => 'Клиент скачал фотографии',
            'body'    => 'Клиент скачал фотографии из коллекции «{collection}».',
            'button'  => 'Открыть коллекцию',
        ],
    ],
];

// Inquiry from the form on a public profile. Labels are in the order the fields are shown.
const MAIL_INQUIRY_TEXTS = [
    'lt' => [
        'subject' => 'Nauja užklausa',
        'title'   => 'Nauja užklausa',
        'body'    => 'Jums parašė lankytojas iš viešo profilio. Kad jam atsakytumėte, tiesiog atsakykite į šį laišką.',
        'labels'  => ['name' => 'Vardas', 'email' => 'El. paštas', 'phone' => 'Telefonas', 'sessionType' => 'Fotosesija', 'date' => 'Pageidaujama data', 'message' => 'Žinutė'],
        'footer'  => 'Užklausa išsiųsta per jūsų „PixelForge“ (pixelforge.pro) profilį. Formą galite išjungti viešo profilio nustatymuose.',
    ],
    'en' => [
        'subject' => 'New inquiry',
        'title'   => 'New inquiry',
        'body'    => 'A visitor to your public profile has written to you. To answer, just reply to this email.',
        'labels'  => ['name' => 'Name', 'email' => 'Email', 'phone' => 'Phone', 'sessionType' => 'Photo session', 'date' => 'Preferred date', 'message' => 'Message'],
        'footer'  => 'Sent through your PixelForge (pixelforge.pro) profile. You can turn the form off in the public profile settings.',
    ],
    'ru' => [
        'subject' => 'Новая заявка',
        'title'   => 'Новая заявка',
        'body'    => 'Вам написал посетитель вашего публичного профиля. Чтобы ответить ему, просто ответьте на это письмо.',
        'labels'  => ['name' => 'Имя', 'email' => 'Эл. почта', 'phone' => 'Телефон', 'sessionType' => 'Фотосессия', 'date' => 'Желаемая дата', 'message' => 'Сообщение'],
        'footer'  => 'Отправлено через ваш профиль PixelForge (pixelforge.pro). Форму можно отключить в настройках публичного профиля.',
    ],
];
