-- Create landlord contacts table for admin phone book
CREATE TABLE IF NOT EXISTS landlord_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone_numbers TEXT[] NOT NULL DEFAULT '{}',
  email TEXT,
  location TEXT,
  property_count INTEGER DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for efficient searching
CREATE INDEX IF NOT EXISTS idx_landlord_contacts_name ON landlord_contacts(name);
CREATE INDEX IF NOT EXISTS idx_landlord_contacts_phone ON landlord_contacts USING GIN(phone_numbers);
CREATE INDEX IF NOT EXISTS idx_landlord_contacts_location ON landlord_contacts(location);

-- Enable RLS
ALTER TABLE landlord_contacts ENABLE ROW LEVEL SECURITY;

-- Only admins can manage landlord contacts
CREATE POLICY "Admins can manage landlord contacts" ON landlord_contacts
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM users 
      WHERE users.id = auth.uid() 
      AND users.role = 'admin'
    )
  );

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_landlord_contacts_updated_at()
RETURNS TRIGGER AS 
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
 LANGUAGE plpgsql;

-- Create trigger for updated_at
CREATE TRIGGER update_landlord_contacts_updated_at
  BEFORE UPDATE ON landlord_contacts
  FOR EACH ROW
  EXECUTE FUNCTION update_landlord_contacts_updated_at();
