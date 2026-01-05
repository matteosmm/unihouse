# UniHouse - Student Accommodation & Marketplace App

A modern React Native mobile application built with Expo for students at Copperbelt University (CBU) and Northrise University to find accommodation and trade items through an integrated marketplace.

## 🎯 Features

### For Students
- **Browse Accommodation Listings**: View available apartments, rooms, houses, and studios
- **Advanced Filtering**: Filter by property type, location, and university proximity
- **Marketplace Hub**: Buy and sell items (electronics, books, furniture, clothing, etc.)
- **Booking System**: Reserve accommodation directly through the app
- **University-Specific**: Tailored for CBU and Northrise University students
- **Beautiful UI**: Airbnb-inspired design with smooth animations

### For Admins/Property Owners
- **Analytics Dashboard**: Comprehensive overview of listings, bookings, and revenue
- **Upload Listings**: Add accommodation with multiple images and detailed information
- **Manage Marketplace**: Add and manage marketplace items
- **Booking Management**: View and manage all student bookings
- **Real-time Updates**: Instant synchronization with Supabase backend

## 🛠️ Tech Stack

- **Framework**: React Native with Expo
- **Language**: TypeScript
- **Navigation**: React Navigation (Stack & Bottom Tabs)
- **Backend**: Supabase (PostgreSQL, Authentication, Storage)
- **UI Components**: Custom components with Airbnb-inspired design
- **State Management**: React Context API
- **Image Handling**: Expo Image Picker
- **Styling**: React Native StyleSheet

## 📋 Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- Expo CLI
- Expo Go app (for testing on physical device)
- Supabase account

## 🚀 Installation

1. **Clone the repository**
   ```bash
   cd c:\Users\matth\Unihouse\unihouse
   ```

2. **Install dependencies**
   ```bash
   npm install --legacy-peer-deps
   ```

3. **Set up Supabase** ✅ CREDENTIALS ALREADY CONFIGURED!
   - Supabase is already integrated with your project
   - URL: `https://zyfingxkfudtltmdljgb.supabase.co`
   - **Next step**: Run the SQL scripts in `/supabase/` folder
   - See `SUPABASE_INTEGRATED.md` for detailed instructions

4. **Run SQL Scripts**
   - Go to https://supabase.com/dashboard
   - Open SQL Editor
   - Run scripts from `/supabase/` folder in order (01-07)
   - See `/supabase/README.md` for details

5. **Start the development server**
   ```bash
   npm start
   ```

6. **Run on your device**
   - Install Expo Go on your iOS or Android device
   - Scan the QR code from the terminal
   - Or press `a` for Android emulator, `i` for iOS simulator

## 📱 App Structure

```
unihouse/
├── src/
│   ├── components/          # Reusable UI components
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   └── Card.tsx
│   ├── config/             # Configuration files
│   │   └── supabase.ts
│   ├── context/            # React Context providers
│   │   └── AuthContext.tsx
│   ├── navigation/         # Navigation setup
│   │   ├── AuthStack.tsx
│   │   ├── StudentTabs.tsx
│   │   ├── AdminTabs.tsx
│   │   └── RootNavigator.tsx
│   ├── screens/            # App screens
│   │   ├── auth/
│   │   │   ├── LoginScreen.tsx
│   │   │   └── RegisterScreen.tsx
│   │   ├── student/
│   │   │   ├── HomeScreen.tsx
│   │   │   ├── ListingsScreen.tsx
│   │   │   └── MarketplaceScreen.tsx
│   │   └── admin/
│   │       ├── DashboardScreen.tsx
│   │       └── AddListingScreen.tsx
│   ├── theme/              # Design system
│   │   ├── colors.ts
│   │   ├── typography.ts
│   │   ├── spacing.ts
│   │   └── index.ts
│   └── types/              # TypeScript types
│       └── index.ts
├── App.tsx                 # Main app component
├── package.json
├── tsconfig.json
└── README.md
```

## 🎨 Design System

The app uses a consistent design system inspired by Airbnb:

- **Primary Color**: #FF385C (Vibrant Red)
- **Secondary Color**: #00A699 (Teal)
- **Typography**: System fonts with consistent sizing
- **Spacing**: 4px base unit system
- **Components**: Reusable, accessible components

## 🔐 Authentication

The app supports two user roles:

1. **Student Account**
   - Browse and book accommodation
   - Access marketplace
   - View personal bookings

2. **Admin Account**
   - Full dashboard with analytics
   - Upload and manage listings
   - Manage marketplace items
   - View all bookings

## 📊 Database Schema

The app uses Supabase with the following main tables:

- **users**: User profiles and authentication
- **listings**: Accommodation listings
- **marketplace_items**: Marketplace products
- **bookings**: Reservation records

See `SUPABASE_SETUP.md` for detailed schema and setup instructions.

## 🔧 Configuration

### Environment Variables

Update the following in `src/config/supabase.ts`:
```typescript
const supabaseUrl = 'YOUR_SUPABASE_URL';
const supabaseAnonKey = 'YOUR_SUPABASE_ANON_KEY';
```

## 📸 Screenshots

(Add screenshots of your app here once built)

## 🚧 Development

### Running Tests
```bash
npm test
```

### Building for Production

**Android**
```bash
npm run android
eas build --platform android
```

**iOS**
```bash
npm run ios
eas build --platform ios
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License.

## 👥 Authors

- Your Name - Initial work

## 🙏 Acknowledgments

- Airbnb for design inspiration
- Supabase for the amazing backend platform
- Expo team for the development tools
- CBU and Northrise University students

## 📞 Support

For support, email support@unihouse.com or open an issue in the repository.

## 🗺️ Roadmap

- [ ] Push notifications for new listings
- [ ] In-app messaging between students and property owners
- [ ] Payment integration
- [ ] Reviews and ratings system
- [ ] Map view for listings
- [ ] Favorites/Wishlist feature
- [ ] Advanced search with filters
- [ ] Social sharing features

## 🐛 Known Issues

- Image upload currently uses placeholder URLs (implement actual upload to Supabase Storage)
- Picker package needs to be installed: `npm install @react-native-picker/picker --legacy-peer-deps`

## 💡 Tips

1. Always test on both iOS and Android
2. Use Expo Go for quick testing during development
3. Keep Supabase credentials secure
4. Follow the TypeScript types for better code quality
5. Use the design system for consistent UI
