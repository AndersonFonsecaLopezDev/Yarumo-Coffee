import type {
  MenuItem as BaseMenuItem,
  MenuCategory as BaseMenuCategory,
  Promotion as BasePromotion,
  TableOrderItem,
  PaymentMethod,
  DailySalesSummary,
} from '@/lib/types'

export type { PaymentMethod, DailySalesSummary }

export type Request = {
  id: string
  table_id: string
  type: 'waiter' | 'bill'
  status: 'pending' | 'acknowledged' | 'done' | 'cancelled' | string
  created_at: string
  table: { label: string } | null
}

export type OrderRequestItem = TableOrderItem

export type OrderRequest = {
  id: string
  table_id: string
  status: 'pending' | 'acknowledged' | 'preparing' | 'delivered' | 'cancelled'
  notes: string
  source?: 'customer' | 'staff'
  payment_method?: PaymentMethod | null
  paid_at?: string | null
  created_at: string
  acknowledged_at: string | null
  delivered_at: string | null
  table: { label: string } | null
  items: OrderRequestItem[]
}

export type MenuCategory = Omit<BaseMenuCategory, 'slug'> & {
  slug?: string
  active: boolean
  created_at?: string
}

export type Promotion = Omit<BasePromotion, 'starts_at'> & {
  starts_at: string
  active: boolean
}

export type CafeTable = {
  id: string
  label: string
  public_token: string
  active: boolean
}

export type RecommendationItem = {
  id: string
  name: string
  rating: number
  comment: string
  table_number: string | null
  status: 'published' | 'pending' | 'hidden'
  created_at: string
}

export type MenuItem = Omit<BaseMenuItem, 'slug' | 'description' | 'available' | 'image_url' | 'gallery_urls'> & {
  slug: string
  description: string
  available: boolean
  image_url: string | null
  gallery_urls: string[]
}

export type MenuForm = {
  name: string
  name_en?: string
  slug: string
  description: string
  description_en?: string
  price_cop: number
  category: string
  category_id?: string
  available: boolean
  sort_order: number
  image_url: string
  gallery_urls: string
  tags?: string
  model_glb_url?: string
  model_usdz_url?: string
  model_poster_url?: string
}

export type CategoryForm = {
  name: string
  name_en?: string
  slug: string
  icon: string
  sort_order: number
  active: boolean
}

export type PromotionForm = {
  title: string
  title_en?: string
  description: string
  description_en?: string
  badge_text: string
  image_url: string
  linked_menu_item_id: string
  starts_at: string
  ends_at: string
  active: boolean
  sort_order: number
}
