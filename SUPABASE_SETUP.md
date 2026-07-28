# Supabase Database Setup for UniHouse

## Prerequisites
1. Create a Supabase account at https://supabase.com
2. Create a new project
3. Copy your project URL and anon key

## Configuration
Update the following file with your Supabase credentials:
- `src/config/supabase.ts`

Replace:
```typescript
const supabaseUrl = 'YOUR_SUPABASE_URL';
const supabaseAnonKey = 'YOUR_SUPABASE_ANON_KEY';
```

## Database Schema

### 1. Users Table
```sql
CREATE TABLE users (
  id UUID REFERENCES auth.users PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
  university TEXT NOT NULL CHECK (university IN ('CBU', 'Northrise')),
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON users
  FOR UPDATE USING (auth.uid() = id);
```

### 2. Listings Table
```sql
CREATE TABLE listings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  location TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('apartment', 'room', 'house', 'studio')),
  amenities TEXT[] DEFAULT '{}',
  images TEXT[] DEFAULT '{}',
  available BOOLEAN DEFAULT TRUE,
  bedrooms INTEGER DEFAULT 1,
  bathrooms INTEGER DEFAULT 1,
  owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
  university_proximity TEXT CHECK (university_proximity IN ('CBU', 'Northrise', 'Both')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE listings ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Anyone can view available listings" ON listings
  FOR SELECT USING (available = TRUE);

CREATE POLICY "Admins can insert listings" ON listings
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Admins can update their listings" ON listings
  FOR UPDATE USING (
    owner_id = auth.uid() AND 
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Admins can delete their listings" ON listings
  FOR DELETE USING (
    owner_id = auth.uid() AND 
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
```

### 3. Marketplace Items Table
```sql
CREATE TABLE marketplace_items (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('electronics', 'books', 'furniture', 'clothing', 'other')),
  images TEXT[] DEFAULT '{}',
  condition TEXT NOT NULL CHECK (condition IN ('new', 'like-new', 'good', 'fair')),
  seller_id UUID REFERENCES users(id) ON DELETE CASCADE,
  sold BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE marketplace_items ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Anyone can view unsold items" ON marketplace_items
  FOR SELECT USING (sold = FALSE);

CREATE POLICY "Users can insert marketplace items" ON marketplace_items
  FOR INSERT WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Users can update their items" ON marketplace_items
  FOR UPDATE USING (seller_id = auth.uid());

CREATE POLICY "Users can delete their items" ON marketplace_items
  FOR DELETE USING (seller_id = auth.uid());
```

### 4. Bookings Table
```sql
CREATE TABLE bookings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  listing_id UUID REFERENCES listings(id) ON DELETE CASCADE,
  student_id UUID REFERENCES users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  total_price DECIMAL(10, 2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Students can view their bookings" ON bookings
  FOR SELECT USING (student_id = auth.uid());

CREATE POLICY "Students can create bookings" ON bookings
  FOR INSERT WITH CHECK (
    student_id = auth.uid() AND
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'student')
  );

CREATE POLICY "Admins can view all bookings" ON bookings
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Admins can update bookings" ON bookings
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );
```

## Storage Buckets

### Create Storage Buckets for Images
```sql
-- Create buckets
INSERT INTO storage.buckets (id, name, public) VALUES ('listings', 'listings', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('marketplace', 'marketplace', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true);

-- Storage policies for listings
CREATE POLICY "Anyone can view listing images" ON storage.objects
  FOR SELECT USING (bucket_id = 'listings');

CREATE POLICY "Admins can upload listing images" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'listings' AND
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
  );

-- Storage policies for marketplace
CREATE POLICY "Anyone can view marketplace images" ON storage.objects
  FOR SELECT USING (bucket_id = 'marketplace');

CREATE POLICY "Users can upload marketplace images" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'marketplace' AND auth.uid() IS NOT NULL);

-- Storage policies for avatars
CREATE POLICY "Anyone can view avatars" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload their avatar" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);
```

## Initial Setup Steps

1. Go to your Supabase project dashboard
2. Navigate to SQL Editor
3. Copy and paste each table creation script above
4. Execute them in order
5. Verify tables are created in the Table Editor
6. Set up storage buckets using the storage policies above
7. Update your `src/config/supabase.ts` with your credentials

## Testing

After setup, you can test by:
1. Creating a test user through the app
2. Verifying the user appears in the `users` table
3. Creating test listings (as admin)
4. Viewing listings (as student)
