# UniHouse Project Structure

## 📁 Complete File Structure

```
unihouse/
│
├── 📱 App.tsx                          # Main application entry point
├── 📄 package.json                     # Dependencies and scripts
├── 📄 tsconfig.json                    # TypeScript configuration
├── 📄 babel.config.js                  # Babel configuration
├── 📄 app.json                         # Expo configuration
│
├── 📚 Documentation
│   ├── README.md                       # Main documentation
│   ├── QUICKSTART.md                   # Quick start guide
│   ├── SUPABASE_SETUP.md              # Database setup instructions
│   └── PROJECT_STRUCTURE.md            # This file
│
├── 📂 src/
│   │
│   ├── 🎨 theme/                       # Design system
│   │   ├── colors.ts                   # Color palette
│   │   ├── typography.ts               # Font styles
│   │   ├── spacing.ts                  # Spacing system
│   │   └── index.ts                    # Theme exports
│   │
│   ├── 🧩 components/                  # Reusable UI components
│   │   ├── Button.tsx                  # Custom button component
│   │   ├── Input.tsx                   # Custom input component
│   │   └── Card.tsx                    # Listing & marketplace cards
│   │
│   ├── ⚙️ config/                      # Configuration files
│   │   └── supabase.ts                 # Supabase client setup
│   │
│   ├── 🔐 context/                     # React Context providers
│   │   └── AuthContext.tsx             # Authentication state management
│   │
│   ├── 📱 screens/                     # App screens
│   │   │
│   │   ├── auth/                       # Authentication screens
│   │   │   ├── LoginScreen.tsx         # Login page
│   │   │   └── RegisterScreen.tsx      # Registration page
│   │   │
│   │   ├── student/                    # Student-facing screens
│   │   │   ├── HomeScreen.tsx          # Student home/dashboard
│   │   │   ├── ListingsScreen.tsx      # Browse accommodations
│   │   │   └── MarketplaceScreen.tsx   # Marketplace hub
│   │   │
│   │   ├── admin/                      # Admin-facing screens
│   │   │   ├── DashboardScreen.tsx     # Admin analytics dashboard
│   │   │   └── AddListingScreen.tsx    # Add new listing
│   │   │
│   │   └── ProfileScreen.tsx           # User profile (shared)
│   │
│   ├── 🧭 navigation/                  # Navigation setup
│   │   ├── RootNavigator.tsx           # Main navigation controller
│   │   ├── AuthStack.tsx               # Auth flow navigation
│   │   ├── StudentTabs.tsx             # Student bottom tabs
│   │   └── AdminTabs.tsx               # Admin bottom tabs
│   │
│   └── 📝 types/                       # TypeScript type definitions
│       └── index.ts                    # All app types
│
└── 📂 assets/                          # Static assets
    ├── icon.png                        # App icon
    ├── splash.png                      # Splash screen
    └── adaptive-icon.png               # Android adaptive icon
```

## 🎯 Key Components Overview

### Theme System (`src/theme/`)
Centralized design system with:
- **Colors**: Primary, secondary, status colors, gradients
- **Typography**: Font sizes, weights, line heights
- **Spacing**: Consistent spacing scale (4px base)

### Components (`src/components/`)
Reusable UI building blocks:
- **Button**: Primary, secondary, outline variants
- **Input**: Text input with icons and validation
- **Card**: Listing and marketplace item cards

### Authentication (`src/context/AuthContext.tsx`)
Manages:
- User authentication state
- Sign in/sign up/sign out
- Role-based access (student/admin)
- Session persistence

### Navigation (`src/navigation/`)
Three-tier navigation:
1. **RootNavigator**: Switches between auth and main app
2. **AuthStack**: Login → Register flow
3. **Tabs**: Role-based bottom navigation
   - Student: Home, Listings, Marketplace, Profile
   - Admin: Dashboard, Add Listing, Manage, Profile

### Screens

#### Authentication Screens
- **LoginScreen**: Email/password login with role detection
- **RegisterScreen**: Account creation with university selection

#### Student Screens
- **HomeScreen**: Dashboard with featured listings and quick actions
- **ListingsScreen**: Browse and filter accommodations
- **MarketplaceScreen**: Buy/sell marketplace items

#### Admin Screens
- **DashboardScreen**: Analytics and management overview
- **AddListingScreen**: Create new accommodation listings

#### Shared Screens
- **ProfileScreen**: User profile and settings

## 🗄️ Database Schema (Supabase)

### Tables
1. **users**: User profiles and authentication
2. **listings**: Accommodation listings
3. **marketplace_items**: Marketplace products
4. **bookings**: Reservation records

### Storage Buckets
1. **listings**: Property images
2. **marketplace**: Product images
3. **avatars**: User profile pictures

## 🔄 Data Flow

```
User Action → Screen Component → Supabase API → Database
                    ↓
              AuthContext (state)
                    ↓
              UI Update
```

## 🎨 Design Principles

1. **Airbnb-Inspired**: Clean, modern, user-friendly
2. **Consistent**: Unified design system
3. **Accessible**: Clear labels and feedback
4. **Responsive**: Works on all screen sizes
5. **Performant**: Optimized images and queries

## 🔐 Security Features

- Row Level Security (RLS) on all tables
- Role-based access control
- Secure password storage
- JWT token authentication
- Protected API routes

## 📊 State Management

- **Global State**: React Context (AuthContext)
- **Local State**: React useState hooks
- **Server State**: Supabase real-time subscriptions
- **Navigation State**: React Navigation

## 🚀 Performance Optimizations

- Lazy loading of images
- Pagination for listings
- Memoized components
- Optimized re-renders
- Efficient database queries

## 🧪 Testing Strategy

1. **Unit Tests**: Component logic
2. **Integration Tests**: Screen flows
3. **E2E Tests**: Complete user journeys
4. **Manual Testing**: Device-specific testing

## 📦 Build & Deploy

### Development
```bash
npm start
```

### Production Build
```bash
# Android
eas build --platform android

# iOS
eas build --platform ios
```

## 🔧 Configuration Files

- **package.json**: Dependencies and scripts
- **tsconfig.json**: TypeScript settings
- **babel.config.js**: Babel transpilation
- **app.json**: Expo configuration
- **.gitignore**: Ignored files

## 🎓 Learning Resources

- [React Native Docs](https://reactnative.dev/)
- [Expo Docs](https://docs.expo.dev/)
- [Supabase Docs](https://supabase.com/docs)
- [React Navigation](https://reactnavigation.org/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)

## 🤝 Contributing Guidelines

1. Follow the existing file structure
2. Use TypeScript for all new files
3. Follow the design system
4. Write meaningful commit messages
5. Test on both iOS and Android
6. Update documentation

## 📝 Naming Conventions

- **Components**: PascalCase (e.g., `Button.tsx`)
- **Screens**: PascalCase with "Screen" suffix (e.g., `HomeScreen.tsx`)
- **Utilities**: camelCase (e.g., `formatDate.ts`)
- **Constants**: UPPER_SNAKE_CASE
- **Types**: PascalCase (e.g., `User`, `Listing`)

## 🎯 Future Enhancements

- [ ] Real-time chat
- [ ] Push notifications
- [ ] Payment integration
- [ ] Map view
- [ ] Reviews & ratings
- [ ] Advanced search
- [ ] Social features
- [ ] Analytics tracking
