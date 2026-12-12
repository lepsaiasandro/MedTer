using backend.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace backend.Data;

public static class DbSeeder
{
    private const string DemoPassword = "pass123";

    /// <param name="seedDemo">
    /// When true, ensure demo users/content exist (and reset demo passwords to pass123).
    /// When false (Production without Seed:Demo), only ensure an admin account exists if missing.
    /// </param>
    public static async Task SeedAsync(IServiceProvider services, bool seedDemo = true)
    {
        var users = services.GetRequiredService<UserManager<ApplicationUser>>();
        var config = services.GetRequiredService<IConfiguration>();

        const string adminEmail = "admin@medter.ge";
        // Demo mode: all accounts (admin included) use pass123.
        // Production without demo: require Seed:AdminPassword for first admin create.
        var adminPassword = seedDemo
            ? DemoPassword
            : config["Seed:AdminPassword"];
        if (!seedDemo && string.IsNullOrWhiteSpace(adminPassword))
            adminPassword = null;

        var admin = await users.FindByEmailAsync(adminEmail);
        if (admin is null)
        {
            if (string.IsNullOrWhiteSpace(adminPassword))
                throw new InvalidOperationException(
                    "Seed:AdminPassword is required on first Production boot. Set Seed__AdminPassword in Azure App Settings.");

            var adminUser = new ApplicationUser
            {
                UserName = adminEmail,
                Email = adminEmail,
                EmailConfirmed = true,
                Role = UserRole.Admin,
                DisplayName = "ადმინისტრატორი",
                CreatedAt = DateTime.UtcNow
            };
            adminUser.SetVerification(VerificationStatus.Approved);
            var create = await users.CreateAsync(adminUser, adminPassword);
            if (!create.Succeeded)
                throw new InvalidOperationException(
                    "Failed to seed admin: " + string.Join("; ", create.Errors.Select(e => e.Description)));
        }
        else
        {
            admin.Role = UserRole.Admin;
            admin.SetVerification(VerificationStatus.Approved);
            admin.EmailConfirmed = true;
            admin.DisplayName = string.IsNullOrWhiteSpace(admin.DisplayName) ? "ადმინისტრატორი" : admin.DisplayName;
            await users.UpdateAsync(admin);
            if (seedDemo)
                await ResetPasswordAsync(users, admin, DemoPassword);
        }

        if (!seedDemo) return;

        await SeedDefaultAdBannersAsync(services);
        await EnsureDemoUsersAsync(users);
        await EnsureDemoAnnouncementsAsync(services);
        await SeedDemoCertificatesAsync(services);
        await SeedDemoGroupChatAsync(services);
    }

    /// <summary>Seed PSP / Aversi partner banners once if the table is empty; keep CTA domains in Latin.</summary>
    public static async Task SeedDefaultAdBannersAsync(IServiceProvider services)
    {
        var db = services.GetRequiredService<AppDbContext>();

        // Existing rows may still have Georgian-script CTAs from earlier seeds.
        var legacy = await db.AdBanners
            .Where(a => a.CtaKa == "პსპ.გე" || a.CtaEn == "პსპ.გე"
                     || a.CtaKa == "ავერსი.გე" || a.CtaEn == "ავერსი.გე"
                     || a.CtaEn == "Visit PSP" || a.CtaEn == "Visit Aversi")
            .ToListAsync();
        foreach (var a in legacy)
        {
            if (a.Brand.Equals("PSP", StringComparison.OrdinalIgnoreCase)
                || a.Href.Contains("psp.ge", StringComparison.OrdinalIgnoreCase))
            {
                a.CtaKa = "psp.ge";
                a.CtaEn = "psp.ge";
            }
            else if (a.Brand.Equals("Aversi", StringComparison.OrdinalIgnoreCase)
                     || a.Href.Contains("aversi.ge", StringComparison.OrdinalIgnoreCase))
            {
                a.CtaKa = "aversi.ge";
                a.CtaEn = "aversi.ge";
            }
        }
        if (legacy.Count > 0) await db.SaveChangesAsync();

        if (await db.AdBanners.AnyAsync()) return;

        db.AdBanners.AddRange(
            new AdBanner
            {
                Brand = "PSP",
                Href = "https://psp.ge/",
                TitleKa = "PSP — ონლაინ აფთიაქი",
                TitleEn = "PSP — online pharmacy",
                TextKa = "45,000+ პროდუქტი, სწრაფი მიწოდება და გარანტირებული ხარისხი.",
                TextEn = "45,000+ products, fast delivery and guaranteed quality.",
                CtaKa = "psp.ge",
                CtaEn = "psp.ge",
                Accent = "#1e4d8c",
                Accent2 = "#0f2d5c",
                SortOrder = 0,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            },
            new AdBanner
            {
                Brand = "Aversi",
                Href = "https://www.aversi.ge/",
                TitleKa = "ავერსი — აფთიაქები მთელ საქართველოში",
                TitleEn = "Aversi — pharmacies across Georgia",
                TextKa = "აფთიაქები, ონლაინ შეკვეთა და მტრედი ბარათის შეთავაზებები.",
                TextEn = "Pharmacies, online ordering and Mtredi card offers.",
                CtaKa = "aversi.ge",
                CtaEn = "aversi.ge",
                Accent = "#c8102e",
                Accent2 = "#8b0a1e",
                SortOrder = 1,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            },
            new AdBanner
            {
                Brand = "Aversi",
                Href = "https://shop.aversi.ge/",
                TitleKa = "ავერსი ონლაინ მაღაზია",
                TitleEn = "Aversi online shop",
                TextKa = "შეუკვეთე მედიკამენტები და პროდუქტები სახლიდან.",
                TextEn = "Order medicines and products from home.",
                CtaKa = "shop.aversi.ge",
                CtaEn = "shop.aversi.ge",
                Accent = "#c8102e",
                Accent2 = "#9f1239",
                SortOrder = 2,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            });

        await db.SaveChangesAsync();
    }

    private static async Task EnsureDemoUsersAsync(UserManager<ApplicationUser> users)
    {
        var centers = new[]
        {
            new { Email = "promed@medter.ge", Name = "ProMed აკადემია", City = "თბილისი", Desc = "კარდიოლოგია და შინაგანი მედიცინა" },
            new { Email = "medlearn@medter.ge", Name = "MedLearn ცენტრი", City = "ბათუმი", Desc = "გადაუდებელი მედიცინა და რეანიმაცია" },
            new { Email = "vitamed@medter.ge", Name = "VitaMed სასწავლო", City = "ქუთაისი", Desc = "პედიატრია და ნეონატოლოგია" },
            new { Email = "neuroedu@medter.ge", Name = "NeuroEdu ინსტიტუტი", City = "თბილისი", Desc = "ნევროლოგია და ნეიროქირურგია" },
        };

        foreach (var c in centers)
        {
            var existing = await users.FindByEmailAsync(c.Email);
            if (existing is null)
            {
                var user = new ApplicationUser
                {
                    UserName = c.Email,
                    Email = c.Email,
                    EmailConfirmed = true,
                    Role = UserRole.TrainingCenter,
                    DisplayName = c.Name,
                    CreatedAt = DateTime.UtcNow,
                    TrainingCenterProfile = new TrainingCenterProfile
                    {
                        Name = c.Name,
                        Description = c.Desc,
                        City = c.City,
                        Phone = "555000000"
                    }
                };
                user.SetVerification(VerificationStatus.Approved);
                // Demo centers can publish without visiting Pricing.
                user.SubscriptionStatus = "active";
                user.SubscriptionPlanId = "center_pro";
                user.SubscriptionCurrentPeriodEnd = DateTime.UtcNow.AddDays(365);
                user.StripeSubscriptionId = $"fake_sub_demo_{c.Email}";
                var create = await users.CreateAsync(user, DemoPassword);
                if (!create.Succeeded)
                    throw new InvalidOperationException(
                        $"Failed to seed {c.Email}: " + string.Join("; ", create.Errors.Select(e => e.Description)));
            }
            else
            {
                existing.Role = UserRole.TrainingCenter;
                existing.EmailConfirmed = true;
                existing.SetVerification(VerificationStatus.Approved);
                if (string.IsNullOrWhiteSpace(existing.DisplayName))
                    existing.DisplayName = c.Name;
                existing.SubscriptionStatus = "active";
                existing.SubscriptionPlanId = "center_pro";
                existing.SubscriptionCurrentPeriodEnd = DateTime.UtcNow.AddDays(365);
                existing.StripeSubscriptionId ??= $"fake_sub_demo_{c.Email}";
                await users.UpdateAsync(existing);
                await ResetPasswordAsync(users, existing, DemoPassword);
            }
        }

        var doctors = new[]
        {
            new { Email = "nino@medter.ge", First = "ნინო", Last = "ბერიძე", Spec = "კარდიოლოგი", City = "თბილისი" },
            new { Email = "giorgi@medter.ge", First = "გიორგი", Last = "ხარაძე", Spec = "პედიატრი", City = "ბათუმი" },
            new { Email = "mariam@medter.ge", First = "მარიამ", Last = "კვარაცხელია", Spec = "ნევროლოგი", City = "ქუთაისი" },
        };

        foreach (var d in doctors)
        {
            var existing = await users.FindByEmailAsync(d.Email);
            if (existing is null)
            {
                var user = new ApplicationUser
                {
                    UserName = d.Email,
                    Email = d.Email,
                    EmailConfirmed = true,
                    Role = UserRole.Doctor,
                    DisplayName = $"{d.First} {d.Last}",
                    CreatedAt = DateTime.UtcNow,
                    DoctorProfile = new DoctorProfile
                    {
                        FirstName = d.First,
                        LastName = d.Last,
                        Specialty = d.Spec,
                        City = d.City,
                        Phone = "555111111"
                    }
                };
                user.SetVerification(VerificationStatus.Approved);
                var create = await users.CreateAsync(user, DemoPassword);
                if (!create.Succeeded)
                    throw new InvalidOperationException(
                        $"Failed to seed {d.Email}: " + string.Join("; ", create.Errors.Select(e => e.Description)));
            }
            else
            {
                existing.Role = UserRole.Doctor;
                existing.EmailConfirmed = true;
                existing.SetVerification(VerificationStatus.Approved);
                if (string.IsNullOrWhiteSpace(existing.DisplayName))
                    existing.DisplayName = $"{d.First} {d.Last}";
                await users.UpdateAsync(existing);
                await ResetPasswordAsync(users, existing, DemoPassword);
            }
        }
    }

    private sealed record DemoTraining(
        string CenterEmail,
        string Title,
        string Type,
        string Category,
        string Format,
        string Summary,
        string Description,
        string? City,
        string Duration,
        int Points,
        int Price,
        int Seats,
        int DayOffset,
        string? MeetingAccess,
        string? PaymentLink = null);

    private static readonly DemoTraining[] DemoTrainings =
    [
        new("promed@medter.ge", "Cardio Update 2026 — გულის უკმარისობის მართვა", "კონფერენცია", "კარდიოლოგია", "დასწრებით",
            "ინტენსიური კურსი ECG ინტერპრეტაციასა და გადაუდებელ კარდიოლოგიაზე.",
            "გეპატიჟებით ორდღიან კონფერენციაზე გულის უკმარისობის თანამედროვე მართვის შესახებ.\n\nპროგრამაში:\n• ECG ინტერპრეტაცია და გადაუდებელი კარდიოლოგია\n• შემთხვევების განხილვა და პრაქტიკული სესიები\n• სერტიფიკატი და უპგ ქულები\n\nრეგისტრაცია სავალდებულოა. ადგილები შეზღუდულია.",
            "თბილისი", "2 დღე", 20, 0, 50, 14,
            "თბილისი, ვაჟა-ფშაველას გამზირი 70, საკონფერენციო დარბაზი"),
        new("promed@medter.ge", "შინაგანი მედიცინის განახლება", "ტრენინგი", "ზოგადი პრაქტიკა", "ონლაინ",
            "თანამედროვე მიდგომები დიაგნოსტიკასა და მკურნალობაში.",
            "ონლაინ ტრენინგი ოჯახის ექიმებისა და შინაგანი მედიცინის სპეციალისტებისთვის.\n\nგანვიხილავთ:\n• თანამედროვე დიაგნოსტიკურ მიდგომებს\n• მკურნალობის ალგორითმებს პირველად რგოლში\n• კლინიკურ შემთხვევებს\n\nშეხვედრის ლინკი გაიგზავნება რეგისტრაციის შემდეგ.",
            null, "6 საათი", 8, 0, 100, 28,
            "https://meet.example.com/medter-internal-medicine"),
        new("medlearn@medter.ge", "Emergency Medicine — რეანიმაციის პრაქტიკული ტრენინგი", "ტრენინგი", "გადაუდებელი მედიცინა", "დასწრებით",
            "პრაქტიკული ტრენინგი BLS/ACLS პროტოკოლებზე.",
            "პრაქტიკული ტრენინგი გადაუდებელი მედიცინის გუნდებისთვის.\n\nრას ისწავლით:\n• BLS/ACLS პროტოკოლები\n• გუნდური რეანიმაცია და კომუნიკაცია\n• სიმულაციური სცენარები\n\nტრენინგი ტარდება ბათუმში. წინასწარი რეგისტრაცია აუცილებელია.",
            "ბათუმი", "1 დღე", 16, 0, 40, 45,
            "ბათუმი, მემედ აბაშიძის გამზირი 12, სიმულაციური ცენტრი"),
        new("promed@medter.ge", "ECG ინტერპრეტაცია პრაქტიკაში", "ტრენინგი", "კარდიოლოგია", "დასწრებით",
            "რიტმის დარღვევები, იშემია და კლინიკური შემთხვევების გარჩევა.",
            "პრაქტიკული ტრენინგი ECG-ის კლინიკურ ინტერპრეტაციაზე.\n\nთემები:\n• რიტმის დარღვევები და იშემიური ცვლილებები\n• რთული შემთხვევების გარჩევა\n• ყოველდღიური პრაქტიკისთვის გამოსადეგი ალგორითმები\n\nღირებულება: 40 ₾. გადახდის შემდეგ დაადასტურეთ რეგისტრაცია.",
            "თბილისი", "6 საათი", 12, 40, 24, 6,
            "თბილისი, კოსტავას 45, სასწავლო ოთახი 2",
            "https://pay.example.com/medter/ecg-practice"),
        new("promed@medter.ge", "არტერიული ჰიპერტენზიის გაიდლაინები", "სემინარი", "კარდიოლოგია", "ონლაინ",
            "2026 წლის რეკომენდაციები და პირველადი რგოლის ალგორითმები.",
            "ონლაინ სემინარი არტერიული ჰიპერტენზიის განახლებული რეკომენდაციების შესახებ.\n\nგანვიხილავთ:\n• 2026 წლის გაიდლაინებს\n• პირველადი რგოლის ალგორითმებს\n• მკურნალობის ტაქტიკას და მონიტორინგს\n\nშეხვედრა Zoom-ზე. რეგისტრაცია უფასოა.",
            null, "3 საათი", 6, 0, 80, 9,
            "https://meet.example.com/medter-hypertension"),
        new("promed@medter.ge", "დიაბეტის მართვა პირველად ჯანდაცვაში", "ტრენინგი", "ენდოკრინოლოგია", "დასწრებით",
            "გლიკემიის მიზნები, ინსულინოთერაპია და გართულებების პრევენცია.",
            "ერთდღიანი ტრენინგი დიაბეტის მართვაზე პირველად ჯანდაცვაში.\n\nპროგრამა:\n• გლიკემიის მიზნები და მონიტორინგი\n• ინსულინოთერაპიის საფუძვლები\n• გართულებების პრევენცია\n\nადგილი: თბილისი. სერტიფიკატი გაიცემა დასრულების შემდეგ.",
            "თბილისი", "1 დღე", 10, 0, 60, 21,
            "თბილისი, ჭავჭავაძის გამზირი 5"),
        new("promed@medter.ge", "რაციონალური ანტიბიოტიკოთერაპია", "კონფერენცია", "ინფექციური დაავადებები", "დასწრებით",
            "რეზისტენტობა, ემპირიული არჩევანი და სტაციონარის პროტოკოლები.",
            "კონფერენცია რაციონალურ ანტიბიოტიკოთერაპიაზე.\n\nგანვიხილავთ:\n• ანტიმიკრობულ რეზისტენტობას\n• ემპირიულ არჩევანს\n• სტაციონარის პროტოკოლებს\n\nღირებულება: 80 ₾. გადაიხადეთ ლინკით და შემდეგ დაარეგისტრირდით პლატფორმაზე.",
            "თბილისი", "1 დღე", 10, 80, 100, 60,
            "თბილისი, რუსთაველის გამზირი 29",
            "https://pay.example.com/medter/antibiotic-therapy"),
        new("promed@medter.ge", "ონკოლოგიური სიფხიზლე ოჯახის ექიმისთვის", "ტრენინგი", "ონკოლოგია", "ონლაინ",
            "ადრეული ნიშნები, მარშრუტიზაცია და სკრინინგის ინტერვალები.",
            "ონლაინ ტრენინგი ოჯახის ექიმებისთვის ონკოლოგიურ სიფხიზლეზე.\n\nთემები:\n• ადრეული ნიშნები და რედ-ფლაგები\n• მარშრუტიზაცია სპეციალისტთან\n• სკრინინგის ინტერვალები\n\nრეგისტრაცია უფასოა. ლინკი გაიგზავნება წინასწარ.",
            null, "4 საათი", 8, 0, 90, 35,
            "https://meet.example.com/medter-oncology"),
        new("medlearn@medter.ge", "BLS/ACLS სიმულაციური სესია", "ტრენინგი", "გადაუდებელი მედიცინა", "დასწრებით",
            "გუნდური რეანიმაცია მანეკენებზე და დეფიბრილაციის პრაქტიკა.",
            "ინტენსიური სიმულაციური სესია BLS/ACLS პროტოკოლებზე.\n\nრას მოიცავს:\n• გუნდური რეანიმაცია მანეკენებზე\n• დეფიბრილაციის პრაქტიკა\n• უკუკავშირი ინსტრუქტორებისგან\n\nღირებულება: 50 ₾. ადგილები შეზღუდულია.",
            "ბათუმი", "8 საათი", 14, 50, 20, 4,
            "ბათუმი, ზუბალაშვილის 18, სიმულაციური დარბაზი",
            "https://pay.example.com/medter/bls-acls"),
        new("medlearn@medter.ge", "ტრავმის პირველადი შეფასება", "ტრენინგი", "გადაუდებელი მედიცინა", "დასწრებით",
            "ATLS პრინციპები: სასუნთქი გზები, შოკი და მეორადი დათვალიერება.",
            "ორდღიანი ტრენინგი ტრავმის პირველად შეფასებაზე (ATLS პრინციპები).\n\nპროგრამა:\n• სასუნთქი გზები და შოკის მართვა\n• პირველადი და მეორადი დათვალიერება\n• პრაქტიკული სცენარები\n\nღირებულება: 120 ₾. გადახდის ლინკი ქვემოთ.",
            "ბათუმი", "2 დღე", 18, 120, 28, 18,
            "ბათუმი, მემედ აბაშიძის გამზირი 12",
            "https://pay.example.com/medter/trauma-assessment"),
        new("medlearn@medter.ge", "ულტრაბგერა გადაუდებელ მედიცინაში", "ტრენინგი", "გადაუდებელი მედიცინა", "დასწრებით",
            "eFAST, ფილტვისა და გულის საწოლთან გამოკვლევა.",
            "პრაქტიკული ტრენინგი საწოლთან ულტრაბგერაზე გადაუდებელ მედიცინაში.\n\nისწავლით:\n• eFAST პროტოკოლს\n• ფილტვისა და გულის გამოკვლევას\n• კლინიკური გადაწყვეტილების მხარდაჭერას\n\nღირებულება: 90 ₾.",
            "ბათუმი", "1 დღე", 14, 90, 16, 12,
            "ბათუმი, გორგილაძის 88",
            "https://pay.example.com/medter/emergency-ultrasound"),
        new("medlearn@medter.ge", "შოკისა და სეფსისის საათი", "სემინარი", "გადაუდებელი მედიცინა", "ონლაინ",
            "ადრეული ამოცნობა, სითხეები და ვაზოპრესორების დაწყება.",
            "მოკლე ონლაინ სემინარი შოკისა და სეფსისის ადრეულ მართვაზე.\n\nთემები:\n• ადრეული ამოცნობა\n• სითხეების ტაქტიკა\n• ვაზოპრესორების დაწყება\n\nრეგისტრაცია უფასოა.",
            null, "3 საათი", 6, 0, 70, 31,
            "https://meet.example.com/medter-sepsis"),
        new("vitamed@medter.ge", "პედიატრიული რეანიმაცია PALS", "ტრენინგი", "პედიატრია", "დასწრებით",
            "ბავშვთა გულ-ფილტვის რეანიმაცია და გუნდური სცენარები.",
            "PALS ტრენინგი პედიატრებისა და გადაუდებელი მედიცინის გუნდებისთვის.\n\nპროგრამა:\n• ბავშვთა გულ-ფილტვის რეანიმაცია\n• გუნდური სცენარები\n• პრაქტიკული უნარები\n\nღირებულება: 70 ₾. ადგილი: ქუთაისი.",
            "ქუთაისი", "1 დღე", 16, 70, 24, 11,
            "ქუთაისი, ჭავჭავაძის 22, სასწავლო ცენტრი",
            "https://pay.example.com/medter/pals"),
        new("vitamed@medter.ge", "ვაქცინაციის განახლებული კალენდარი", "სემინარი", "პედიატრია", "ონლაინ",
            "ეროვნული კალენდარი, უკუჩვენებები და მშობლებთან კომუნიკაცია.",
            "ონლაინ სემინარი ვაქცინაციის განახლებული კალენდრის შესახებ.\n\nგანვიხილავთ:\n• ეროვნულ კალენდარს\n• უკუჩვენებებსა და გვერდით ეფექტებს\n• მშობლებთან კომუნიკაციას\n\nრეგისტრაცია უფასოა.",
            null, "3 საათი", 6, 0, 120, 7,
            "https://meet.example.com/medter-vaccines"),
        new("vitamed@medter.ge", "ნეონატალური სიყვითლის მართვა", "ტრენინგი", "ნეონატოლოგია", "დასწრებით",
            "რისკის შეფასება, ფოტოთერაპია და ჰოსპიტალიზაციის კრიტერიუმები.",
            "ტრენინგი ნეონატალური სიყვითლის მართვაზე.\n\nთემები:\n• რისკის შეფასება\n• ფოტოთერაპია\n• ჰოსპიტალიზაციის კრიტერიუმები\n\nტარდება ქუთაისში. რეგისტრაცია სავალდებულოა.",
            "ქუთაისი", "5 საათი", 8, 0, 36, 33,
            "ქუთაისი, ნიკეას 5"),
        new("vitamed@medter.ge", "ბავშვთა ასთმა და ალერგია", "კონფერენცია", "პედიატრია", "დასწრებით",
            "ინჰალაციური თერაპია, გამწვავება და გრძელვადიანი კონტროლი.",
            "კონფერენცია ბავშვთა ასთმისა და ალერგიის მართვაზე.\n\nპროგრამა:\n• ინჰალაციური თერაპია\n• გამწვავების მართვა\n• გრძელვადიანი კონტროლი\n\nადგილი: ქუთაისი. რეგისტრაცია უფასოა.",
            "ქუთაისი", "1 დღე", 12, 0, 70, 52,
            "ქუთაისი, წერეთლის 14"),
        new("vitamed@medter.ge", "ფსიქიკური ჯანმრთელობა პირველად რგოლში", "სემინარი", "ზოგადი პრაქტიკა", "ონლაინ",
            "შფოთვა, დეპრესია და როდის გადავამისამართოთ სპეციალისტთან.",
            "ონლაინ სემინარი ფსიქიკური ჯანმრთელობის საკითხებზე პირველად რგოლში.\n\nგანვიხილავთ:\n• შფოთვასა და დეპრესიას\n• სკრინინგსა და პირველად დახმარებას\n• როდის გადავამისამართოთ სპეციალისტთან\n\nრეგისტრაცია უფასოა.",
            null, "4 საათი", 8, 0, 80, 22,
            "https://meet.example.com/medter-mental-health"),
        new("neuroedu@medter.ge", "ინსულტის მწვავე მართვა", "ტრენინგი", "ნევროლოგია", "დასწრებით",
            "დროის ფანჯარა, თრომბოლიზისი და სიმპტომური ზრუნვა.",
            "ერთდღიანი ტრენინგი ინსულტის მწვავე მართვაზე.\n\nთემები:\n• დროის ფანჯარა და თრომბოლიზისი\n• სიმპტომური ზრუნვა\n• გუნდური პროტოკოლები\n\nადგილი: თბილისი. რეგისტრაცია სავალდებულოა.",
            "თბილისი", "1 დღე", 15, 0, 36, 5,
            "თბილისი, ვაჟა-ფშაველას გამზირი 27"),
        new("neuroedu@medter.ge", "ეპილეფსიის დიაგნოსტიკა", "სემინარი", "ნევროლოგია", "ონლაინ",
            "პირველი გულყრა, EEG ჩვენებები და ანტიკონვულსანტის არჩევა.",
            "ონლაინ სემინარი ეპილეფსიის დიაგნოსტიკაზე.\n\nგანვიხილავთ:\n• პირველი გულყრის შეფასებას\n• EEG ჩვენებებს\n• ანტიკონვულსანტის არჩევას\n\nრეგისტრაცია უფასოა.",
            null, "4 საათი", 8, 0, 90, 16,
            "https://meet.example.com/medter-epilepsy"),
        new("neuroedu@medter.ge", "თავის ტკივილის დიფერენციული დიაგნოზი", "ტრენინგი", "ნევროლოგია", "დასწრებით",
            "შაკიკი, საშიში ნიშნები და პირველადი დახმარება.",
            "პრაქტიკული ტრენინგი თავის ტკივილის დიფერენციულ დიაგნოზზე.\n\nთემები:\n• შაკიკი და პირველადი ტკივილები\n• საშიში ნიშნები\n• პირველადი დახმარება\n\nღირებულება: 30 ₾.",
            "თბილისი", "6 საათი", 10, 30, 40, 26,
            "თბილისი, ყაზბეგის 12",
            "https://pay.example.com/medter/headache-ddx"),
        new("neuroedu@medter.ge", "ნეიროვიზუალიზაციის საფუძვლები", "ტრენინგი", "ნევროლოგია", "ონლაინ",
            "CT და MRI: როდის რომელს ვირჩევთ და როგორ ვკითხულობთ დასკვნას.",
            "ონლაინ ტრენინგი ნეიროვიზუალიზაციის საფუძვლებზე.\n\nისწავლით:\n• როდის ავირჩიოთ CT ან MRI\n• როგორ წავიკითხოთ დასკვნა\n• კლინიკური მაგალითები\n\nრეგისტრაცია უფასოა.",
            null, "5 საათი", 12, 0, 80, 40,
            "https://meet.example.com/medter-neuroimaging"),
        new("medlearn@medter.ge", "გულ-ფილტვის რეანიმაციის განახლება", "ტრენინგი", "გადაუდებელი მედიცინა", "დასწრებით",
            "გასული პრაქტიკული სესია განახლებულ BLS ალგორითმზე.",
            "გასული პრაქტიკული სესია განახლებულ BLS ალგორითმზე.\n\nმონაწილეებმა გაიმეორეს გულ-ფილტვის რეანიმაციის ძირითადი ნაბიჯები და გუნდური კომუნიკაცია.",
            "ბათუმი", "4 საათი", 8, 0, 30, -12,
            "ბათუმი, მემედ აბაშიძის გამზირი 12"),
        new("vitamed@medter.ge", "პედიატრიული გასტროენტეროლოგია", "სემინარი", "პედიატრია", "ონლაინ",
            "გასული სემინარი დიარეის, რეჰიდრატაციისა და კვების შესახებ.",
            "გასული ონლაინ სემინარი პედიატრიულ გასტროენტეროლოგიაზე.\n\nგანვიხილეთ დიარეა, რეჰიდრატაცია და კვების რეკომენდაციები პირველად რგოლში.",
            null, "3 საათი", 6, 0, 60, -20,
            "https://meet.example.com/medter-gastro"),
    ];

    private static async Task EnsureDemoAnnouncementsAsync(IServiceProvider services)
    {
        var db = services.GetRequiredService<AppDbContext>();
        var users = services.GetRequiredService<UserManager<ApplicationUser>>();
        var today = DateTime.UtcNow.Date;

        var centerIds = new Dictionary<string, string>();
        foreach (var email in DemoTrainings.Select(t => t.CenterEmail).Distinct())
        {
            var center = await users.FindByEmailAsync(email);
            if (center is not null) centerIds[email] = center.Id;
        }

        var existingTitles = await db.Announcements
            .Select(a => a.Title)
            .ToListAsync();
        var known = new HashSet<string>(existingTitles);

        foreach (var item in DemoTrainings)
        {
            if (known.Contains(item.Title)) continue;
            if (!centerIds.TryGetValue(item.CenterEmail, out var centerId)) continue;

            var start = today.AddDays(item.DayOffset).AddHours(item.Format == "ონლაინ" ? 18 : 10);
            db.Announcements.Add(new Announcement
            {
                Title = item.Title,
                Type = item.Type,
                Category = item.Category,
                Format = item.Format,
                ShortDescription = item.Summary,
                Description = item.Description,
                City = item.City,
                MeetingAccess = item.MeetingAccess,
                Duration = item.Duration,
                Language = "ქართული",
                Points = item.Points,
                Price = item.Price,
                PaymentLink = item.PaymentLink,
                Seats = item.Seats,
                Status = "Published",
                CenterUserId = centerId,
                StartDate = start,
                RegistrationDeadline = start.AddDays(-1),
                CreatedAt = today.AddDays(Math.Min(item.DayOffset, 0) - 3)
            });
            known.Add(item.Title);
        }

        await db.SaveChangesAsync();

        // Refresh copy/pricing on existing demo trainings so restarts pick up fuller descriptions.
        var byTitle = DemoTrainings.ToDictionary(t => t.Title, StringComparer.Ordinal);
        var demoTitles = byTitle.Keys.ToList();
        var existingDemo = await db.Announcements
            .Where(a => demoTitles.Contains(a.Title))
            .ToListAsync();
        foreach (var a in existingDemo)
        {
            if (!byTitle.TryGetValue(a.Title, out var item)) continue;
            a.ShortDescription = item.Summary;
            a.Description = item.Description;
            a.Price = item.Price;
            a.PaymentLink = item.PaymentLink;
        }
        if (existingDemo.Count > 0)
            await db.SaveChangesAsync();

        await SeedDemoFeedInterestsAsync(db, users);

        // Keep demo feed usable: if every published demo training is in the past,
        // roll start dates forward relative to today (idempotent on each boot).
        var demoCenterIds = centerIds.Values.ToList();
        if (demoCenterIds.Count == 0) return;

        var demo = await db.Announcements
            .Where(a => a.Status == "Published" && demoCenterIds.Contains(a.CenterUserId))
            .OrderBy(a => a.Id)
            .ToListAsync();
        if (demo.Count == 0) return;
        if (demo.Any(a => a.StartDate == null || a.StartDate.Value.Date >= today)) return;

        for (var i = 0; i < demo.Count; i++)
            demo[i].StartDate = today.AddDays(4 + (i % 12) * 5);

        await db.SaveChangesAsync();
    }

    /// <summary>
    /// Stable, varied registration counts so the feed does not show every demo training as empty.
    /// </summary>
    private static async Task SeedDemoFeedInterestsAsync(AppDbContext db, UserManager<ApplicationUser> users)
    {
        var doctors = new List<ApplicationUser>();
        foreach (var email in new[] { "nino@medter.ge", "giorgi@medter.ge", "mariam@medter.ge" })
        {
            var doctor = await users.FindByEmailAsync(email);
            if (doctor is not null) doctors.Add(doctor);
        }
        if (doctors.Count == 0) return;

        var titles = DemoTrainings.Select(t => t.Title).ToList();
        var announcements = await db.Announcements
            .Where(a => titles.Contains(a.Title) && a.Status == "Published")
            .Select(a => new { a.Id, a.Title })
            .ToListAsync();
        if (announcements.Count == 0) return;

        var announcementIds = announcements.Select(a => a.Id).ToList();
        var doctorIds = doctors.Select(d => d.Id).ToList();
        var existing = await db.Interests
            .Where(i => announcementIds.Contains(i.AnnouncementId) && doctorIds.Contains(i.DoctorUserId))
            .Select(i => new { i.AnnouncementId, i.DoctorUserId })
            .ToListAsync();
        var have = existing.Select(i => (i.AnnouncementId, i.DoctorUserId)).ToHashSet();

        var added = false;
        foreach (var announcement in announcements)
        {
            var hash = StableHash(announcement.Title);
            for (var i = 0; i < doctors.Count; i++)
            {
                if ((hash + i * 7) % 5 >= 2) continue;
                var key = (announcement.Id, doctors[i].Id);
                if (!have.Add(key)) continue;
                db.Interests.Add(new Interest
                {
                    AnnouncementId = announcement.Id,
                    DoctorUserId = doctors[i].Id
                });
                added = true;
            }
        }

        if (added) await db.SaveChangesAsync();
    }

    private static int StableHash(string value)
    {
        unchecked
        {
            var hash = 17;
            foreach (var c in value)
                hash = hash * 31 + c;
            return hash & int.MaxValue;
        }
    }

    private static async Task ResetPasswordAsync(UserManager<ApplicationUser> users, ApplicationUser user, string password)
    {
        var token = await users.GeneratePasswordResetTokenAsync(user);
        var reset = await users.ResetPasswordAsync(user, token, password);
        if (!reset.Succeeded)
            throw new InvalidOperationException(
                $"Failed to reset password for {user.Email}: " + string.Join("; ", reset.Errors.Select(e => e.Description)));
    }

    /// <summary>
    /// Idempotent demo certificates for sample doctors (also runs on already-seeded DBs).
    /// </summary>
    public static async Task SeedDemoCertificatesAsync(IServiceProvider services)
    {
        var db = services.GetRequiredService<AppDbContext>();
        if (await db.Certificates.AnyAsync()) return;

        var users = services.GetRequiredService<UserManager<ApplicationUser>>();
        var nino = await users.FindByEmailAsync("nino@medter.ge");
        var giorgi = await users.FindByEmailAsync("giorgi@medter.ge");
        var mariam = await users.FindByEmailAsync("mariam@medter.ge");

        var samples = new (ApplicationUser? User, string Title, int Points, string Center, DateTime Issued)[]
        {
            (nino, "Cardio Update 2026 — გულის უკმარისობის მართვა", 20, "ProMed აკადემია", new DateTime(2026, 3, 12, 10, 0, 0, DateTimeKind.Utc)),
            (nino, "ECG ინტერპრეტაციის პრაქტიკული კურსი", 12, "ProMed აკადემია", new DateTime(2025, 11, 8, 14, 30, 0, DateTimeKind.Utc)),
            (nino, "შინაგანი მედიცინის განახლება", 8, "VitaMed სასწავლო", new DateTime(2025, 9, 22, 9, 0, 0, DateTimeKind.Utc)),
            (giorgi, "პედიატრიული რეანიმაციის ტრენინგი", 16, "MedLearn ცენტრი", new DateTime(2026, 2, 18, 11, 0, 0, DateTimeKind.Utc)),
            (giorgi, "ვაქცინაციის თანამედროვე მიდგომები", 10, "VitaMed სასწავლო", new DateTime(2025, 12, 5, 16, 0, 0, DateTimeKind.Utc)),
            (giorgi, "ნეონატოლოგიის ბაზისური მოდული", 14, "VitaMed სასწავლო", new DateTime(2025, 8, 14, 10, 0, 0, DateTimeKind.Utc)),
            (mariam, "ინსულტის მართვის ალგორითმები", 18, "NeuroEdu ინსტიტუტი", new DateTime(2026, 1, 20, 13, 0, 0, DateTimeKind.Utc)),
            (mariam, "ნევროლოგიური გადაუდებელი მდგომარეობები", 15, "NeuroEdu ინსტიტუტი", new DateTime(2025, 10, 3, 9, 30, 0, DateTimeKind.Utc)),
            (mariam, "Emergency Medicine — რეანიმაციის პრაქტიკული ტრენინგი", 16, "MedLearn ცენტრი", new DateTime(2025, 7, 11, 12, 0, 0, DateTimeKind.Utc)),
        };

        foreach (var s in samples)
        {
            if (s.User is null) continue;
            db.Certificates.Add(new Certificate
            {
                DoctorUserId = s.User.Id,
                Title = s.Title,
                Points = s.Points,
                CenterName = s.Center,
                IssuedAt = s.Issued,
            });
        }

        await db.SaveChangesAsync();
    }

    /// <summary>
    /// Idempotent demo group chat for Cardio Update training + registered doctors.
    /// </summary>
    public static async Task SeedDemoGroupChatAsync(IServiceProvider services)
    {
        var db = services.GetRequiredService<AppDbContext>();
        if (await db.ChatGroups.AnyAsync()) return;

        var users = services.GetRequiredService<UserManager<ApplicationUser>>();
        var center = await users.FindByEmailAsync("promed@medter.ge");
        var nino = await users.FindByEmailAsync("nino@medter.ge");
        var giorgi = await users.FindByEmailAsync("giorgi@medter.ge");
        var mariam = await users.FindByEmailAsync("mariam@medter.ge");
        if (center is null) return;

        var announcement = await db.Announcements
            .FirstOrDefaultAsync(a => a.CenterUserId == center.Id && a.Status == "Published");
        if (announcement is null) return;

        foreach (var doctor in new[] { nino, giorgi, mariam })
        {
            if (doctor is null) continue;
            var interested = await db.Interests
                .AnyAsync(i => i.AnnouncementId == announcement.Id && i.DoctorUserId == doctor.Id);
            if (!interested)
                db.Interests.Add(new Interest { AnnouncementId = announcement.Id, DoctorUserId = doctor.Id });
        }
        await db.SaveChangesAsync();

        var group = new ChatGroup
        {
            AnnouncementId = announcement.Id,
            Name = announcement.Title,
            CreatedByUserId = center.Id,
            CreatedAt = DateTime.UtcNow
        };
        group.Members.Add(new ChatGroupMember { UserId = center.Id });
        foreach (var interest in await db.Interests.Where(i => i.AnnouncementId == announcement.Id).ToListAsync())
            group.Members.Add(new ChatGroupMember { UserId = interest.DoctorUserId });

        group.Messages.Add(new GroupMessage
        {
            SenderId = center.Id,
            Text = "გამარჯობა! ეს არის ტრენინგის ჯგუფური ჩატი. კითხვები აქ დაწერეთ.",
            SentAt = DateTime.UtcNow
        });

        db.ChatGroups.Add(group);
        await db.SaveChangesAsync();
    }
}
