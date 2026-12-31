-- psql -v ON_ERROR_STOP=1 -f supabase/tests/nuitee_stays.test.sql
-- EMPTY disposable PostgreSQL database ONLY. Synthetic tables, no network calls.
create role anon;
create role authenticated;
create table public.booking_carts (
 cart_id text primary key, status text, member_id text, email text, currency text, total numeric, taxes numeric,
 payload jsonb, source text, created_at timestamptz default now()
);
create table public.altea_bookings (
 id uuid primary key default gen_random_uuid(), booking_reference text unique, cart_id text unique, pnr_locator text,
 booking_type text, product_type text, customer_member_id text, customer_email text, customer_name text, status text,
 payment_status text, fulfillment_status text, origin text, destination text, departure_date date, return_date date,
 currency text, total_amount numeric, tax_amount numeric, source_page text, source_channel text, supplier text,
 supplier_order_id text, supplier_booking_reference text, payment_reference text, ticketing_status text, payload jsonb,
 created_at timestamptz, updated_at timestamptz, unique (supplier,supplier_order_id)
);
create table public.altea_booking_components (
 booking_id uuid, component_type text, supplier text, supplier_reference text, title text, status text, quantity int,
 currency text, unit_amount numeric, total_amount numeric, payload jsonb, updated_at timestamptz,
 unique (booking_id,supplier,supplier_reference)
);
create table public.altea_passengers (
 booking_id uuid, passenger_ref text, pax_type text, first_name text, last_name text, display_name text, gender text,
 date_of_birth date, nationality text, apis_status text, document_status text, checkin_status text,
 supplier_passenger_id text, payload jsonb, updated_at timestamptz, unique (booking_id,passenger_ref)
);
create table public.customer_profiles_booking_links (
 member_id text, booking_reference text, last_name text, status text, linked_at timestamptz, payload jsonb,
 booking_id uuid, link_source text, verified_at timestamptz
);
create table public.altea_pnr_history(booking_id uuid,pnr_locator text,event_type text,payload jsonb,supplier text,created_at timestamptz);
create table public.altea_sync_events(source_system text,event_type text,entity_type text,entity_id text,status text,message text,payload jsonb);

\ir ../migrations/20261231160000_nuitee_stays.sql

create trigger test_confirm after insert or update on public.booking_carts for each row
 execute function public.sync_confirmed_booking_cart_to_altea();

insert into public.booking_carts(cart_id,status,total,currency,payload) values
 ('hotel','Confirmed',139,'USD','{"productType":"HOTEL_ONLY","stayBooking":{"provider":"Nuitee","id":"ntb_s_123","reference":"A1","totalAmount":"139.00","accommodation":{"name":"Test Hotel"}},"travelers":[{"givenName":"Test","familyName":"Traveler"}],"paymentIntentId":"pi_test","payment":{"status":"succeeded","capturedAt":"test","paymentIntentId":"pi_test"}}'),
 ('trip','Confirmed',599,'USD','{"productType":"PACKAGE","airOrder":{"id":"ord_test","bookingReference":"B1"},"stayBooking":{"provider":"Nuitee","id":"ntb_s_234","totalAmount":"109.00","reference":"A2"}}'),
 ('legacy','Confirmed',100,'USD','{"productType":"HOTEL_ONLY","stayBooking":{"id":"bok_old","reference":"C1"}}'),
 ('review','ReconciliationRequired',150,'USD','{"productType":"HOTEL_ONLY","stayBooking":{"provider":"Nuitee","id":"ntb_s_999"}}');
update public.booking_carts set status=status;

do $$
begin
 if (select count(*) from public.altea_bookings)<>3 or (select count(*) from public.altea_booking_components)<>3
    or (select count(*) from public.altea_passengers)<>1 then raise exception 'Missing or duplicate record'; end if;
 if not exists (select 1 from public.altea_bookings b join public.altea_booking_components c on c.booking_id=b.id
      where b.cart_id='hotel' and b.payment_status='paid' and b.supplier='NUITEE' and c.supplier='NUITEE' and c.title='Test Hotel')
    or not exists (select 1 from public.altea_bookings b join public.altea_booking_components c on c.booking_id=b.id
      where b.cart_id='trip' and b.supplier='DUFFEL' and b.supplier_order_id='ord_test' and c.supplier='NUITEE' and c.total_amount=109 and c.supplier_reference='ntb_s_234')
    or not exists (select 1 from public.altea_bookings where cart_id='legacy' and supplier='DUFFEL')
    or exists (select 1 from public.altea_bookings where cart_id='review')
    or has_function_privilege('anon','public.sync_confirmed_booking_cart_to_altea()','EXECUTE')
    or has_function_privilege('authenticated','public.sync_confirmed_booking_cart_to_altea()','EXECUTE')
 then raise exception 'Supplier, amount or permissions changed'; end if;
end $$;
