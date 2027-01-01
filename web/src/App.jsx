import { lazy, Suspense, useEffect } from 'react';
import { createBrowserRouter, RouterProvider, Outlet, ScrollRestoration, Navigate, useLocation, useNavigationType, useParams } from 'react-router-dom';
import { trackSiteVisit, trackPageEvents } from './lib/siteTracker.js';
import { journeyPage } from './lib/journey.js';
import { pxPageView } from './lib/pixel.js';
import { MotionConfig } from 'framer-motion';
import { I18nProvider } from './lib/i18n.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { CartProvider } from './lib/cart.jsx';
import { ToastProvider } from './components/ui/Toast.jsx';
import { BuyerProvider } from './lib/buyer.jsx';
import CartSync from './components/market/CartSync.jsx';
import RouteFallback from './components/RouteFallback.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import NotFound from './pages/NotFound.jsx';
const MarketHome = lazy(() => import('./pages/market/MarketHome.jsx'));
const StoresDirectory = lazy(() => import('./pages/market/StoresDirectory.jsx'));
const MarketSearch = lazy(() => import('./pages/market/MarketSearch.jsx'));
const CategoryPage = lazy(() => import('./pages/market/CategoryPage.jsx'));
const Departments = lazy(() => import('./pages/market/Departments.jsx'));
const MarketCart = lazy(() => import('./pages/market/MarketCart.jsx'));
const MarketInvite = lazy(() => import('./pages/market/Invite.jsx'));
const Occasion = lazy(() => import('./pages/market/Occasion.jsx'));
const FriendVote = lazy(() => import('./pages/market/FriendVote.jsx'));
const SharedList = lazy(() => import('./pages/market/SharedList.jsx'));
const NearMe = lazy(() => import('./pages/market/NearMe.jsx'));
const Questions = lazy(() => import('./pages/dashboard/Questions.jsx'));
const AdminQuestions = lazy(() => import('./pages/admin/Questions.jsx'));
const MarketRoom = lazy(() => import('./pages/market/Room.jsx'));
const MarketFavorites = lazy(() => import('./pages/market/MarketFavorites.jsx'));
const Compare = lazy(() => import('./pages/market/Compare.jsx'));
const MarketCheckout = lazy(() => import('./pages/market/MarketCheckout.jsx'));
const MarketOrderSuccess = lazy(() => import('./pages/market/MarketOrderSuccess.jsx'));
const VisualSearch = lazy(() => import('./pages/market/VisualSearch.jsx'));
const Login = lazy(() => import('./pages/auth/Login.jsx'));
const Register = lazy(() => import('./pages/auth/Register.jsx'));
const Setup = lazy(() => import('./pages/auth/Setup.jsx'));
const Forgot = lazy(() => import('./pages/auth/Forgot.jsx'));
const Track = lazy(() => import('./pages/market/Track.jsx'));
const Join = lazy(() => import('./pages/market/Join.jsx'));
const Account = lazy(() => import('./pages/market/Account.jsx'));
const LookShare = lazy(() => import('./pages/market/LookShare.jsx'));
const LookOfDayDetail = lazy(() => import('./pages/market/LookOfDayDetail.jsx'));
const Legal = lazy(() => import('./pages/market/Legal.jsx'));
const About = lazy(() => import('./pages/market/About.jsx'));
const Request = lazy(() => import('./pages/market/Request.jsx'));
const CustomDesign = lazy(() => import('./pages/market/CustomDesign.jsx'));
const CustomTrack = lazy(() => import('./pages/market/CustomTrack.jsx'));
const SizesJoin = lazy(() => import('./pages/market/SizesJoin.jsx'));
const Bride = lazy(() => import('./pages/market/Bride.jsx'));
const BrideBox = lazy(() => import('./pages/market/BrideBox.jsx'));
const ServicesHub = lazy(() => import('./pages/market/ServicesHub.jsx'));
const BanhaRunner = lazy(() => import('./pages/market/BanhaRunner.jsx'));
const Pos = lazy(() => import('./pages/pos/Pos.jsx'));
const RemoteScanner = lazy(() => import('./pages/pos/RemoteScanner.jsx'));
const ContactSupport = lazy(() => import('./pages/market/ContactSupport.jsx'));
const Feedback = lazy(() => import('./pages/market/Feedback.jsx'));

const StoreLayout = lazy(() => import('./pages/store/StoreLayout.jsx'));
const StoreHome = lazy(() => import('./pages/store/StoreHome.jsx'));
const Shop = lazy(() => import('./pages/store/Shop.jsx'));
const Product = lazy(() => import('./pages/store/Product.jsx'));
const Categories = lazy(() => import('./pages/store/Categories.jsx'));
const Search = lazy(() => import('./pages/store/Search.jsx'));
const Favorites = lazy(() => import('./pages/store/Favorites.jsx'));
const CartPage = lazy(() => import('./pages/store/CartPage.jsx'));
const Checkout = lazy(() => import('./pages/store/Checkout.jsx'));
const OrderSuccess = lazy(() => import('./pages/store/OrderSuccess.jsx'));

const DashboardLayout = lazy(() => import('./pages/dashboard/DashboardLayout.jsx'));
const BiometricGate = lazy(() => import('./components/auth/BiometricGate.jsx'));
const Overview = lazy(() => import('./pages/dashboard/Overview.jsx'));
const Orders = lazy(() => import('./pages/dashboard/Orders.jsx'));
const OrderDetail = lazy(() => import('./pages/dashboard/OrderDetail.jsx'));
const Products = lazy(() => import('./pages/dashboard/Products.jsx'));
const ProductEditor = lazy(() => import('./pages/dashboard/ProductEditor.jsx'));
const NewProduct = lazy(() => import('./pages/dashboard/NewProduct.jsx'));
const QuickAdd = lazy(() => import('./pages/dashboard/QuickAdd.jsx'));
const Offers = lazy(() => import('./pages/dashboard/Offers.jsx'));
const Promotions = lazy(() => import('./pages/dashboard/Promotions.jsx'));
const PromotionEditor = lazy(() => import('./pages/dashboard/PromotionEditor.jsx'));
const Banners = lazy(() => import('./pages/dashboard/Banners.jsx'));
const Stories = lazy(() => import('./pages/dashboard/Stories.jsx'));
const DashCategories = lazy(() => import('./pages/dashboard/Categories.jsx'));
const Customers = lazy(() => import('./pages/dashboard/Customers.jsx'));
const DashMoney = lazy(() => import('./pages/dashboard/Money.jsx'));
const DashRestock = lazy(() => import('./pages/dashboard/Restock.jsx'));
const DashMessages = lazy(() => import('./pages/dashboard/Messages.jsx'));
const Analytics = lazy(() => import('./pages/dashboard/Analytics.jsx'));
const Settings = lazy(() => import('./pages/dashboard/Settings.jsx'));
const Services = lazy(() => import('./pages/dashboard/Services.jsx'));
const Reviews = lazy(() => import('./pages/dashboard/Reviews.jsx'));
const ThemeEditor = lazy(() => import('./pages/dashboard/ThemeEditor.jsx'));
const StoreDesigner = lazy(() => import('./pages/dashboard/StoreDesigner.jsx'));
const AdminApp = lazy(() => import('./pages/admin/AdminApp.jsx'));
const AdminOverview = lazy(() => import('./pages/admin/Overview.jsx'));
const AdminStores = lazy(() => import('./pages/admin/Stores.jsx'));
const AdminQuickAdd = lazy(() => import('./pages/admin/QuickAdd.jsx'));
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts.jsx'));
const AdminDepartments = lazy(() => import('./pages/admin/Departments.jsx'));
const AdminImageLibrary = lazy(() => import('./pages/admin/ImageLibrary.jsx'));
const AdminOrders = lazy(() => import('./pages/admin/Orders.jsx'));
const AdminDeliveries = lazy(() => import('./pages/admin/Deliveries.jsx'));
const AdminDeliveryPeople = lazy(() => import('./pages/admin/DeliveryPeople.jsx'));
const AdminDeliveryRates = lazy(() => import('./pages/admin/DeliveryRates.jsx'));
const AdminDeliveryZones = lazy(() => import('./pages/admin/DeliveryZones.jsx'));
const AdminSubscriptions = lazy(() => import('./pages/admin/Subscriptions.jsx'));
const AdminServices = lazy(() => import('./pages/admin/Services.jsx'));
const AdminReturns = lazy(() => import('./pages/admin/Returns.jsx'));
const AdminSourcing = lazy(() => import('./pages/admin/Sourcing.jsx'));
const AdminCustomRequests = lazy(() => import('./pages/admin/CustomRequests.jsx'));
const AdminBrides = lazy(() => import('./pages/admin/Brides.jsx'));
const AdminGuide = lazy(() => import('./pages/admin/AdminGuide.jsx'));
const AdminBuyers = lazy(() => import('./pages/admin/Buyers.jsx'));
const AdminPhotos = lazy(() => import('./pages/admin/Photos.jsx'));
const AdminReports = lazy(() => import('./pages/admin/Reports.jsx'));
const AdminTraffic = lazy(() => import('./pages/admin/Traffic.jsx'));
const AdminVisitors = lazy(() => import('./pages/admin/Visitors.jsx'));
const AdminCouriers = lazy(() => import('./pages/admin/Couriers.jsx'));
const AdminAlerts = lazy(() => import('./pages/admin/Alerts.jsx'));
const AdminGrowth = lazy(() => import('./pages/admin/Growth.jsx'));
const AdminInsights = lazy(() => import('./pages/admin/Insights.jsx'));
const AdminAudit = lazy(() => import('./pages/admin/AuditLog.jsx'));
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews.jsx'));
const AdminStories = lazy(() => import('./pages/admin/Stories.jsx'));
const AdminCampaigns = lazy(() => import('./pages/admin/Campaigns.jsx'));
const AdminCoupons = lazy(() => import('./pages/admin/Coupons.jsx'));
const AdminWheel = lazy(() => import('./pages/admin/Wheel.jsx'));
const AdminGrowthTools = lazy(() => import('./pages/admin/GrowthTools.jsx'));
const AdminNotifications = lazy(() => import('./pages/admin/Notifications.jsx'));
const AdminApplications = lazy(() => import('./pages/admin/Applications.jsx'));
const AdminSaleCampaigns = lazy(() => import('./pages/admin/SaleCampaigns.jsx'));
const AdminStylistLog = lazy(() => import('./pages/admin/StylistLog.jsx'));
const AdminLookReview = lazy(() => import('./pages/admin/LookReview.jsx'));
const AdminStylistTraining = lazy(() => import('./pages/admin/StylistTraining.jsx'));
const AdminFeatured = lazy(() => import('./pages/admin/AdsHub.jsx'));
const AdvertiserPage = lazy(() => import('./pages/market/AdvertiserPage.jsx'));
const StoreManage = lazy(() => import('./pages/admin/StoreManage.jsx'));
const AdminStaff = lazy(() => import('./pages/admin/Staff.jsx'));
const AdminSystem = lazy(() => import('./pages/admin/System.jsx'));
const Staff = lazy(() => import('./pages/dashboard/Staff.jsx'));
const More = lazy(() => import('./pages/dashboard/More.jsx'));

import BackToTop from './components/ui/BackToTop.jsx';
import CampaignLayer from './components/campaign/CampaignLayer.jsx';
import SiteMessage from './components/market/SiteMessage.jsx';

function Root() {
  const { pathname, state } = useLocation();
  const navType = useNavigationType();
  useEffect(() => {
    trackSiteVisit(pathname);
    trackPageEvents(pathname);
    journeyPage(pathname);
    pxPageView();
    if (navType !== 'POP' && !state?.keepScroll) window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); // «back» keeps its place (the list pages restore it themselves)
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Suspense fallback={<RouteFallback />}>
      <CampaignLayer pathname={pathname} />
      <Outlet />
      <BackToTop />
      <SiteMessage />
      <ScrollRestoration getKey={(loc) => loc.pathname} />
    </Suspense>
  );
}

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <NotFound crashed />,
    children: [
      { path: '/', element: <MarketHome /> },
      { path: '/stores', element: <StoresDirectory /> },
      { path: '/search', element: <MarketSearch /> },
      { path: '/c/:slug/:kind?', element: <CategoryPage /> },
      { path: '/categories', element: <Departments /> },
      { path: '/market-cart', element: <MarketCart /> },
      { path: '/market-checkout', element: <MarketCheckout /> },
      { path: '/market-order-success', element: <MarketOrderSuccess /> },
      { path: '/favorites', element: <MarketFavorites /> },
      { path: '/invite', element: <MarketInvite /> },
      { path: '/vote/:token', element: <FriendVote /> },
      { path: '/list/:token', element: <SharedList /> },
      { path: '/near', element: <NearMe /> },
      { path: '/ramadan', element: <Occasion key="ramadan" which="ramadan" /> },
      { path: '/eid', element: <Occasion key="eid" which="eid" /> },
      { path: '/room', element: <MarketRoom /> },
      { path: '/room/:code', element: <MarketRoom /> },
      { path: '/compare', element: <Compare /> },
      { path: '/visual', element: <VisualSearch /> },
      { path: '/login', element: <Login /> },
      { path: '/login/forgot', element: <Forgot /> },
      { path: '/register', element: <Register /> },
      { path: '/setup/:token', element: <Setup /> },
      { path: '/track', element: <Track /> },
      { path: '/track/:token', element: <Track /> },
      { path: '/join', element: <Join /> },
      { path: '/account', element: <Account /> },
      { path: '/look/:token', element: <LookShare /> },
      { path: '/look-of-day/:index', element: <LookOfDayDetail /> },
      { path: '/a/:slug', element: <AdvertiserPage /> },
      { path: '/about', element: <About /> },
      { path: '/legal', element: <Legal /> },
      { path: '/legal/:doc', element: <Legal /> },
      { path: '/request', element: <Request /> },
      { path: '/custom-design', element: <CustomDesign /> },
      { path: '/custom-design/new', element: <CustomDesign draw /> },
      { path: '/custom/:token', element: <CustomTrack /> },
      { path: '/sizes/:token', element: <SizesJoin /> },
      { path: '/jihaz', element: <Bride /> },
      { path: '/bride/:token', element: <BrideBox /> },
      { path: '/services', element: <ServicesHub /> },
      { path: '/request/:token', element: <Request /> },
      { path: '/play/banha', element: <BanhaRunner /> },
      { path: '/pos', element: <Pos /> },
      { path: '/scan/:token', element: <RemoteScanner /> }, // a phone used as the cashier's barcode scanner
      {
        path: '/s/:slug',
        element: <StoreLayout />,
        children: [
          { index: true, element: <StoreHome /> },
          { path: 'shop', element: <Shop /> },
          { path: 'p/:pslug', element: <Product /> },
          { path: 'categories', element: <Categories /> },
          { path: 'search', element: <Search /> },
          { path: 'favorites', element: <Favorites /> },
          { path: 'cart', element: <CartPage /> },
          { path: 'checkout', element: <Checkout /> },
          { path: 'order/:number', element: <OrderSuccess /> },
          { path: '*', element: <NotFound inStore /> },
        ],
      },
      {
        path: '/dashboard',
        element: <BiometricGate><DashboardLayout /></BiometricGate>,
        children: [
          { index: true, element: <Overview /> },
          { path: 'orders', element: <Orders /> },
          { path: 'orders/:id', element: <OrderDetail /> },
          { path: 'products', element: <Products /> },
          { path: 'products/new', element: <NewProduct /> },
          { path: 'products/quick', element: <QuickAdd /> },
          { path: 'products/:id', element: <ProductEditor /> },
          { path: 'offers', element: <Offers /> },
          { path: 'promotions', element: <Promotions /> },
          { path: 'promotions/new', element: <PromotionEditor /> },
          { path: 'promotions/:id', element: <PromotionEditor /> },
          { path: 'banners', element: <Banners /> },
          { path: 'stories', element: <Stories /> },
          { path: 'categories', element: <DashCategories /> },
          { path: 'customers', element: <Customers /> },
          { path: 'money', element: <DashMoney /> },
          { path: 'restock', element: <DashRestock /> },
          { path: 'messages', element: <DashMessages /> },
          { path: 'analytics', element: <Analytics /> },
          { path: 'settings', element: <Settings /> },
          { path: 'services', element: <Services /> },
          { path: 'reviews', element: <Reviews /> },
          { path: 'questions', element: <Questions /> },
          { path: 'theme', element: <ThemeEditor /> },
          { path: 'design', element: <StoreDesigner /> },
          { path: 'staff', element: <Staff /> },
          { path: 'more', element: <More /> },
          { path: '*', element: <Navigate to="/dashboard" replace /> },
        ],
      },
      {
        path: '/admin',
        element: <AdminApp />,
        children: [
          { index: true, element: <AdminOverview /> },
          { path: 'staff', element: <AdminStaff /> },
          { path: 'stores', element: <AdminStores /> },
          { path: 'products', element: <AdminProducts /> },
          { path: 'quick-add', element: <AdminQuickAdd /> },
          { path: 'departments', element: <AdminDepartments /> },
          { path: 'image-library', element: <AdminImageLibrary /> },
          { path: 'orders', element: <AdminOrders /> },
          { path: 'deliveries', element: <AdminDeliveries /> },
          { path: 'delivery-people', element: <AdminDeliveryPeople /> },
          { path: 'delivery-rates', element: <AdminDeliveryRates /> },
          { path: 'delivery-zones', element: <AdminDeliveryZones /> },
          { path: 'subscriptions', element: <AdminSubscriptions /> },
          { path: 'services', element: <AdminServices /> },
          { path: 'returns', element: <AdminReturns /> },
          { path: 'questions', element: <AdminQuestions /> },
          { path: 'sourcing', element: <AdminSourcing /> },
          { path: 'custom-requests', element: <AdminCustomRequests /> },
          { path: 'brides', element: <AdminBrides /> },
          { path: 'brides/:id', element: <AdminBrides /> },
          { path: 'guide', element: <AdminGuide /> },
          { path: 'buyers', element: <AdminBuyers /> },
          { path: 'photos', element: <AdminPhotos /> },
          { path: 'coupons', element: <AdminCoupons /> },
          { path: 'wheel', element: <AdminWheel /> },
          { path: 'growth-tools', element: <AdminGrowthTools /> },
          { path: 'notifications', element: <AdminNotifications /> },
          { path: 'applications', element: <AdminApplications /> },
          { path: 'sales', element: <AdminSaleCampaigns /> },
          { path: 'stylist-log', element: <AdminStylistLog /> },
          { path: 'look-review', element: <AdminLookReview /> },
          { path: 'stylist/training', element: <AdminStylistTraining /> },
          { path: 'ads', element: <Navigate to="/admin/featured" replace /> },
          { path: 'featured', element: <AdminFeatured /> },
          { path: 'advertisers', element: <Navigate to="/admin/featured?tab=advertisers" replace /> },
          { path: 'traffic', element: <AdminTraffic /> },
          { path: 'visitors', element: <AdminVisitors /> },
          { path: 'couriers', element: <AdminCouriers /> },
          { path: 'alerts', element: <AdminAlerts /> },
          { path: 'growth', element: <AdminGrowth /> },
          { path: 'insights', element: <AdminInsights /> },
          { path: 'audit', element: <AdminAudit /> },
          { path: 'reviews', element: <AdminReviews /> },
          { path: 'stories', element: <AdminStories /> },
          { path: 'campaigns', element: <AdminCampaigns /> },
          { path: 'reports', element: <AdminReports /> },
          { path: 'system', element: <AdminSystem /> },
          {
            path: 'manage/:slug',
            element: <StoreManage />,
            children: [
              { path: 'products', element: <Products /> },
              { path: 'products/new', element: <NewProduct /> },
              { path: 'products/quick', element: <QuickAdd /> },
              { path: 'products/:id', element: <ProductEditor /> },
              { path: '*', element: <ManageToProducts /> },
            ],
          },
          { path: '*', element: <Navigate to="/admin" replace /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

/** Unknown page under /admin/manage/:slug → that store's products (absolute, so it can never loop). */
function ManageToProducts() { const { slug } = useParams(); return <Navigate to={`/admin/manage/${slug}/products`} replace />; }

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <I18nProvider>
          <AuthProvider>
            <BuyerProvider>
            <CartProvider>
              <CartSync />
              <ToastProvider>
                <RouterProvider router={router} />
              </ToastProvider>
            </CartProvider>
            </BuyerProvider>
          </AuthProvider>
        </I18nProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
