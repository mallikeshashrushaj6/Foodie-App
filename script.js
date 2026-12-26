
const categories = [
    { name: "Biryani", image: "Foodie images/biryani.jpg", icon: "🍛" },
    { name: "Pizza", image: "Foodie images/pizza.jpg", icon: "🍕" },
    { name: "Burger", image: "Foodie images/burger.jpg", icon: "🍔" },
    { name: "Dosa", image: "Foodie images/dosa.jpg", icon: "🥞" },
    { name: "Cake", image: "Foodie images/cake.jpg", icon: "🍰" },
    { name: "Rolls", image: "Foodie images/rolls.jpg", icon: "🌯" }
];

const foodVisuals = {
    Biryani: { image: "Foodie images/biryani.jpg", icon: "🍛" },
    Pizza: { image: "Foodie images/pizza.jpg", icon: "🍕" },
    Burger: { image: "Foodie images/burger.jpg", icon: "🍔" },
    Dosa: { image: "Foodie images/dosa.jpg", icon: "🥞" },
    Cake: { image: "Foodie images/cake.jpg", icon: "🍰" },
    Rolls: { image: "Foodie images/rolls.jpg", icon: "🌯" }
};

const CART_STORAGE_KEY = "foodie-cart";
const DELIVERY_LOCATION_STORAGE_KEY = "foodie-delivery-location";
const supabaseClient = window.foodieSupabase;
const menuClient = window.foodieSupabaseMenu || supabaseClient;
let foods = [];
let cart = [];
let selectedCategory = "All";
let selectedSort = "default";
let menuLoaded = false;
let menuLoadError = null;
let currentUser = null;
let deliveryLocation = null;
let pendingGpsLocation = null;
let pendingCityNavigation = null;

const categoryList = document.getElementById("category-list");
const categoryFilters = document.getElementById("category-filters");
const restaurantGrid = document.getElementById("restaurant-grid");
const searchInput = document.getElementById("search");
const searchFeedback = document.getElementById("search-feedback");
const sortInput = document.getElementById("sort-by");
const resultsCount = document.getElementById("results-count");
const appStatus = document.getElementById("app-status");
const authActions = document.getElementById("auth-actions");
const checkoutButton = document.querySelector(".checkout-btn");
const cartStatus = document.getElementById("cart-status");
const clearCartButton = document.getElementById("clear-cart");
const locationButton = document.getElementById("location-button");
const locationDialog = document.getElementById("delivery-location-dialog");
const deliveryAddressInput = document.getElementById("delivery-address");
const locationStatus = document.getElementById("location-status");
const locationGpsDetails = document.getElementById("location-gps-details");
const useGpsButton = document.getElementById("use-gps-location");
const groceryCategoryList = document.getElementById("grocery-category-list");

function setupHorizontalCarousel(list, controls, previousButton, nextButton) {
    const updateControls = () => {
        const maxScroll = list.scrollWidth - list.clientWidth;
        const canScroll = maxScroll > 1;

        controls.hidden = !canScroll;
        previousButton.disabled = !canScroll || list.scrollLeft <= 1;
        nextButton.disabled = !canScroll || list.scrollLeft >= maxScroll - 1;
    };
    const scroll = direction => {
        list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: "smooth" });
    };

    previousButton.addEventListener("click", () => scroll(-1));
    nextButton.addEventListener("click", () => scroll(1));
    list.addEventListener("scroll", updateControls, { passive: true });
    window.addEventListener("resize", updateControls);
    updateControls();

    return updateControls;
}

const updateFoodCarouselControls = setupHorizontalCarousel(
    categoryList,
    document.getElementById("food-carousel-controls"),
    document.getElementById("category-scroll-prev"),
    document.getElementById("category-scroll-next")
);
setupHorizontalCarousel(
    groceryCategoryList,
    document.getElementById("grocery-carousel-controls"),
    document.getElementById("grocery-scroll-prev"),
    document.getElementById("grocery-scroll-next")
);

function loadCart() {
    const savedCart = localStorage.getItem(CART_STORAGE_KEY);

    if (!savedCart) {
        return [];
    }

    try {
        const parsedCart = JSON.parse(savedCart);

        if (!Array.isArray(parsedCart)) {
            throw new Error("Saved cart must be a list.");
        }

        return parsedCart.filter(item =>
            foods.some(food => food.id === item.id) &&
            Number.isInteger(item.quantity) &&
            item.quantity > 0
        );
    } catch (error) {
        console.error("Could not restore the saved cart:", error);
        return [];
    }
}

function setAppStatus(message, type = "info") {
    appStatus.textContent = message;
    appStatus.className = `app-status ${type}`;
    appStatus.hidden = !message;
}

function setCartStatus(message, type = "info") {
    cartStatus.textContent = message;
    cartStatus.className = `cart-status ${type}`;
    cartStatus.hidden = !message;
}

function setLocationStatus(message, type = "info") {
    locationStatus.textContent = message;
    locationStatus.className = `location-status ${type}`;
}

function isValidDeliveryLocation(location) {
    const hasAddress = typeof location.address === "string" && location.address.trim().length > 0;
    const hasLatitude = Number.isFinite(location.latitude);
    const hasLongitude = Number.isFinite(location.longitude);

    return (
        (!hasAddress || location.address.trim().length <= 300) &&
        (hasAddress || (hasLatitude && hasLongitude)) &&
        hasLatitude === hasLongitude &&
        (!hasLatitude || (
            location.latitude >= -90 &&
            location.latitude <= 90 &&
            location.longitude >= -180 &&
            location.longitude <= 180
        )) &&
        (location.accuracyMeters === null ||
            (hasLatitude && Number.isFinite(location.accuracyMeters) && location.accuracyMeters >= 0))
    );
}

function loadDeliveryLocation() {
    const savedLocation = sessionStorage.getItem(DELIVERY_LOCATION_STORAGE_KEY);

    if (!savedLocation) {
        return null;
    }

    const location = JSON.parse(savedLocation);

    if (
        !location ||
        typeof location !== "object" ||
        typeof location.address !== "string" ||
        !(location.latitude === null || Number.isFinite(location.latitude)) ||
        !(location.longitude === null || Number.isFinite(location.longitude)) ||
        !(location.accuracyMeters === null || Number.isFinite(location.accuracyMeters)) ||
        !isValidDeliveryLocation(location)
    ) {
        throw new Error("The saved delivery location is invalid. Please enter it again.");
    }

    return {
        address: location.address.trim(),
        latitude: location.latitude,
        longitude: location.longitude,
        accuracyMeters: location.accuracyMeters
    };
}

function renderDeliveryLocation() {
    const label = document.getElementById("delivery-location-label");
    const coordinates = document.getElementById("delivery-location-coordinates");
    const hasCoordinates = deliveryLocation &&
        Number.isFinite(deliveryLocation.latitude) &&
        Number.isFinite(deliveryLocation.longitude);

    label.textContent = deliveryLocation
        ? (deliveryLocation.address || "GPS delivery location")
        : "Choose delivery location";
    coordinates.hidden = !hasCoordinates;
    coordinates.textContent = hasCoordinates
        ? Number.isFinite(deliveryLocation.accuracyMeters)
            ? `GPS ±${Math.round(deliveryLocation.accuracyMeters)} m`
            : "GPS coordinates selected"
        : "";
}

function renderGpsDetails() {
    const hasCoordinates = pendingGpsLocation &&
        Number.isFinite(pendingGpsLocation.latitude) &&
        Number.isFinite(pendingGpsLocation.longitude);

    locationGpsDetails.hidden = !hasCoordinates;
    locationGpsDetails.textContent = hasCoordinates
        ? `Coordinates: ${pendingGpsLocation.latitude.toFixed(6)}, ${pendingGpsLocation.longitude.toFixed(6)}.${Number.isFinite(pendingGpsLocation.accuracyMeters)
            ? ` GPS accuracy: ±${Math.round(pendingGpsLocation.accuracyMeters)} m.`
            : ""}`
        : "";
}

function openLocationDialog(city = null) {
    const isCitySelection = typeof city === "string";
    deliveryAddressInput.value = isCitySelection
        ? city
        : deliveryLocation
            ? deliveryLocation.address
            : "";
    pendingGpsLocation = !isCitySelection && deliveryLocation &&
        Number.isFinite(deliveryLocation.latitude) &&
        Number.isFinite(deliveryLocation.longitude)
        ? {
            latitude: deliveryLocation.latitude,
            longitude: deliveryLocation.longitude,
            accuracyMeters: deliveryLocation.accuracyMeters
        }
        : null;
    pendingCityNavigation = isCitySelection ? city : null;
    setLocationStatus(isCitySelection
        ? `Add your street and area in ${city}, or use GPS. This city selection does not confirm delivery availability.`
        : "");
    renderGpsDetails();
    locationDialog.showModal();
    if (isCitySelection) {
        deliveryAddressInput.focus();
        deliveryAddressInput.setSelectionRange(deliveryAddressInput.value.length, deliveryAddressInput.value.length);
    }
}

function saveDeliveryLocation() {
    const location = {
        address: deliveryAddressInput.value.trim(),
        latitude: pendingGpsLocation ? pendingGpsLocation.latitude : null,
        longitude: pendingGpsLocation ? pendingGpsLocation.longitude : null,
        accuracyMeters: pendingGpsLocation ? pendingGpsLocation.accuracyMeters : null
    };

    if (location.address.length > 300 || !isValidDeliveryLocation(location)) {
        setLocationStatus("Enter a delivery address or select a GPS location before saving.", "error");
        return;
    }

    if (
        pendingCityNavigation &&
        !pendingGpsLocation &&
        location.address.toLocaleLowerCase() === pendingCityNavigation.toLocaleLowerCase()
    ) {
        setLocationStatus("Add your street and area after the city name, or use GPS.", "error");
        return;
    }

    try {
        sessionStorage.setItem(DELIVERY_LOCATION_STORAGE_KEY, JSON.stringify(location));
    } catch (error) {
        setLocationStatus(`Could not save the delivery location: ${error.message}`, "error");
        return;
    }

    deliveryLocation = location;
    renderDeliveryLocation();
    const navigateToRestaurants = Boolean(pendingCityNavigation);
    pendingCityNavigation = null;
    locationDialog.close();
    if (navigateToRestaurants) {
        document.getElementById("restaurants").scrollIntoView({ behavior: "smooth" });
    }
}

function clearDeliveryLocation() {
    try {
        sessionStorage.removeItem(DELIVERY_LOCATION_STORAGE_KEY);
    } catch (error) {
        setLocationStatus(`Could not clear the saved location: ${error.message}`, "error");
        return;
    }

    deliveryLocation = null;
    pendingGpsLocation = null;
    pendingCityNavigation = null;
    renderDeliveryLocation();
    locationDialog.close();
}

function useCurrentGpsLocation() {
    if (!navigator.geolocation) {
        setLocationStatus("GPS location is not available in this browser. Enter your address instead.", "error");
        return;
    }

    useGpsButton.disabled = true;
    setLocationStatus("Requesting your GPS location...");

    navigator.geolocation.getCurrentPosition(
        position => {
            pendingGpsLocation = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                accuracyMeters: position.coords.accuracy
            };
            renderGpsDetails();
            setLocationStatus("GPS location found. Save to use it for delivery.", "success");
            useGpsButton.disabled = false;
        },
        error => {
            const message = error.code === 1
                ? "GPS permission was denied. Allow location access or enter your address."
                : error.code === 3
                    ? "GPS location timed out. Try again or enter your address."
                    : "Could not determine your GPS location. Try again or enter your address.";
            setLocationStatus(message, "error");
            useGpsButton.disabled = false;
        },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
}

function renderAuthActions() {
    authActions.replaceChildren();

    if (!currentUser) {
        const loginLink = document.createElement("a");
        loginLink.className = "auth-link";
        loginLink.href = window.location.protocol === "file:"
            ? "http://localhost:8000/login.html"
            : "login.html";
        loginLink.textContent = "Log in";
        authActions.appendChild(loginLink);
        return;
    }

    const profileLink = document.createElement("a");
    profileLink.className = "auth-link";
    profileLink.href = "profile.html#orders";
    profileLink.textContent = "My orders";
    authActions.appendChild(profileLink);
}

function showImageFallback(image, icon, className) {
    image.addEventListener("error", () => {
        const placeholder = document.createElement("div");
        placeholder.className = `image-placeholder ${className}`;
        placeholder.textContent = icon;
        placeholder.setAttribute("aria-hidden", "true");
        image.replaceWith(placeholder);
    }, { once: true });
}

function selectCategory(categoryName) {
    selectedCategory = categoryName;
    displayCategories();
    displayCategoryFilters();
    displayFoods();
}

function getAvailableCategories() {
    if (foods.length === 0) {
        return categories;
    }

    const availableNames = new Set(foods.map(food => food.category));
    const existingCategories = categories.filter(category => availableNames.has(category.name));
    const knownNames = new Set(categories.map(category => category.name));
    const additionalCategories = [...availableNames]
        .filter(categoryName => !knownNames.has(categoryName))
        .sort((first, second) => first.localeCompare(second))
        .map(name => ({
            name,
            image: foodVisuals[name] ? foodVisuals[name].image : null,
            icon: foodVisuals[name] ? foodVisuals[name].icon : "🍽️"
        }));

    return [...existingCategories, ...additionalCategories];
}

function refreshCategoryViews() {
    const availableNames = getAvailableCategories().map(category => category.name);

    if (selectedCategory !== "All" && !availableNames.includes(selectedCategory)) {
        selectedCategory = "All";
    }

    displayCategories();
    displayCategoryFilters();
}

// RENDER CATEGORIES

function displayCategories() {
    categoryList.replaceChildren();

    getAvailableCategories().forEach(category => {
        const card = document.createElement("button");
        card.className = `category-card${selectedCategory === category.name ? " selected" : ""}`;
        card.setAttribute("aria-label", category.name);
        card.setAttribute("aria-pressed", String(selectedCategory === category.name));

        if (category.image) {
            const image = document.createElement("img");
            image.src = category.image;
            image.alt = category.name;
            showImageFallback(image, category.icon, "category-image-placeholder");
            card.appendChild(image);
        } else {
            const placeholder = document.createElement("div");
            placeholder.className = "image-placeholder category-image-placeholder";
            placeholder.textContent = category.icon;
            placeholder.setAttribute("aria-hidden", "true");
            card.appendChild(placeholder);
        }

        const heading = document.createElement("h3");
        heading.textContent = category.name;

        card.appendChild(heading);

        card.addEventListener("click", () => {
            selectCategory(category.name);
        });

        categoryList.appendChild(card);
    });

    updateFoodCarouselControls();
}

function displayCategoryFilters() {
    categoryFilters.replaceChildren();

    ["All", ...getAvailableCategories().map(category => category.name)].forEach(categoryName => {
        const button = document.createElement("button");
        const isSelected = selectedCategory === categoryName;

        button.className = `filter-chip${isSelected ? " selected" : ""}`;
        button.textContent = categoryName;
        button.setAttribute("aria-pressed", String(isSelected));
        button.addEventListener("click", () => selectCategory(categoryName));
        categoryFilters.appendChild(button);
    });
}

// RENDER FOOD CARDS

function displayFoods() {
    const query = searchInput.value.trim().toLowerCase();

    const filtered = foods.filter(food => {
        const matchesSearch =
            food.name.toLowerCase().includes(query) ||
            food.restaurant.toLowerCase().includes(query) ||
            food.category.toLowerCase().includes(query);

        const matchesCategory =
            selectedCategory === "All" ||
            food.category === selectedCategory;

        return matchesSearch && matchesCategory;
    });

    filtered.sort((a, b) => {
        if (selectedSort === "price-asc") {
            return a.price - b.price || a.id - b.id;
        }

        if (selectedSort === "price-desc") {
            return b.price - a.price || a.id - b.id;
        }

        return a.id - b.id;
    });

    restaurantGrid.replaceChildren();
    resultsCount.textContent = `${filtered.length} ${filtered.length === 1 ? "item" : "items"}`;
    updateSearchFeedback(query, filtered.length);

    if (filtered.length === 0) {
        const message = document.createElement("p");
        message.className = "empty-results";
        message.textContent = foods.length > 0
            ? "No dishes found. Try another search or category."
            : menuLoadError
                ? "The menu is unavailable. Check the Supabase connection and setup."
                : "Loading the menu...";
        restaurantGrid.appendChild(message);
        return;
    }

    filtered.forEach(food => {
        const card = document.createElement("div");
        card.className = "restaurant-card";

        const visual = foodVisuals[food.category];
        let image;

        if (visual) {
            image = document.createElement("img");
            image.src = visual.image;
            image.alt = food.name;
            image.loading = "lazy";
            showImageFallback(image, visual.icon, "restaurant-image-placeholder");
        } else {
            image = document.createElement("div");
            image.className = "image-placeholder restaurant-image-placeholder";
            image.textContent = "🍽️";
            image.setAttribute("aria-hidden", "true");
        }

        const info = document.createElement("div");
        info.className = "restaurant-info";

        const heading = document.createElement("h3");
        heading.textContent = food.name;

        const restaurant = document.createElement("p");
        restaurant.textContent = food.restaurant;

        const price = document.createElement("p");
        price.className = "food-price";
        price.textContent = `₹${food.price}`;

        const meta = document.createElement("div");
        meta.className = "food-meta";
        meta.append(price);

        const button = document.createElement("button");
        button.className = "add-button";
        button.textContent = "Add to Cart";

        button.addEventListener("click", () => {
            addToCart(food.id);
        });

        info.append(heading, restaurant, meta, button);
        card.append(image, info);
        restaurantGrid.appendChild(card);
    });
}

function updateSearchFeedback(query, resultCount) {
    if (!query) {
        searchFeedback.textContent = "";
        searchFeedback.hidden = true;
        return;
    }

    if (!menuLoaded) {
        searchFeedback.textContent = menuLoadError
            ? "Search is unavailable because the menu could not be loaded."
            : "Loading menu results...";
    } else if (resultCount === 0) {
        searchFeedback.textContent = `No dishes or restaurants match "${searchInput.value.trim()}". Try another search.`;
    } else {
        searchFeedback.textContent = `${resultCount} ${resultCount === 1 ? "match" : "matches"} found. Press Enter to view results.`;
    }

    searchFeedback.hidden = false;
}

// ADD TO CART

function addToCart(foodId) {
    const food = foods.find(item => item.id === foodId);

    if (!food) {
        return;
    }

    const existing = cart.find(item => item.id === foodId);

    if (existing) {
        if (existing.quantity >= 99) {
            setCartStatus("You can order up to 99 of each item.", "error");
            document.getElementById("cart-overlay").classList.add("active");
            return;
        }

        existing.quantity++;
    } else {
        cart.push({
            id: foodId,
            quantity: 1
        });
    }

    setCartStatus("");
    updateCart();
}

// UPDATE CART

function updateCart() {
    const count = cart.reduce(
        (total, item) => total + item.quantity, 0
    );

    document.getElementById("cart-count").textContent = count;

    const cartItems = document.getElementById("cart-items");
    cartItems.replaceChildren();

    if (cart.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "empty-cart";
        emptyMessage.textContent = "Your cart is empty. Add a dish to get started.";
        cartItems.appendChild(emptyMessage);
    }

    let total = 0;

    cart.forEach(item => {
        const food = foods.find(food => food.id === item.id);

        if (!food) return;

        total += food.price * item.quantity;

        const row = document.createElement("div");
        row.className = "cart-item";

        const details = document.createElement("div");

        const name = document.createElement("span");
        name.textContent = food.name;

        const restaurant = document.createElement("small");
        restaurant.textContent = food.restaurant;
        details.append(name, restaurant);

        const quantity = document.createElement("span");
        quantity.textContent = `₹${food.price} × ${item.quantity}`;

        const decrease = document.createElement("button");
        decrease.textContent = "−";
        decrease.addEventListener("click", () => changeQuantity(item.id, -1));

        const increase = document.createElement("button");
        increase.textContent = "+";
        increase.addEventListener("click", () => changeQuantity(item.id, 1));

        row.append(details, quantity, decrease, increase);
        cartItems.appendChild(row);
    });

    document.getElementById("cart-total").textContent = total;
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    clearCartButton.disabled = cart.length === 0;
}

function clearCart() {
    cart = [];
    updateCart();
    setCartStatus("Cart cleared. Add dishes to start a new order.", "success");
}

clearCartButton.addEventListener("click", clearCart);

// CHANGE QUANTITY

function changeQuantity(foodId, amount) {
    const item = cart.find(item => item.id === foodId);

    if (!item) return;

    if (amount > 0 && item.quantity >= 99) {
        setCartStatus("You can order up to 99 of each item.", "error");
        return;
    }

    item.quantity += amount;

    if (item.quantity <= 0) {
        cart = cart.filter(item => item.id !== foodId);
    }

    updateCart();
}

// OPEN / CLOSE CART

function toggleCart() {
    document.getElementById("cart-overlay")
        .classList.toggle("active");
}

// CHECKOUT

async function checkout() {
    if (cart.length === 0) {
        setAppStatus("Your cart is empty.", "error");
        return;
    }

    if (!deliveryLocation) {
        setAppStatus("Choose a delivery address or GPS location before checkout.", "error");
        openLocationDialog();
        return;
    }

    if (window.location.protocol === "file:") {
        setAppStatus(window.foodieSupabaseConfigError, "error");
        return;
    }

    if (!supabaseClient) {
        setAppStatus(window.foodieSupabaseConfigError, "error");
        return;
    }

    if (!currentUser) {
        window.location.href = "login.html?next=checkout";
        return;
    }

    checkoutButton.disabled = true;
    setAppStatus("Placing your order...");

    try {
        const { data, error } = await supabaseClient.rpc("place_orders", {
            p_items: cart.map(item => ({
                id: item.id,
                quantity: item.quantity
            })),
            p_delivery_location: {
                address: deliveryLocation.address || null,
                latitude: deliveryLocation.latitude,
                longitude: deliveryLocation.longitude,
                accuracy_meters: deliveryLocation.accuracyMeters
            }
        });

        if (error) {
            const isMissingCheckoutFunction =
                error.code === "PGRST202" ||
                error.message.toLowerCase().includes("could not find the function public.place_orders");

            setCartStatus(
                isMissingCheckoutFunction
                    ? `Supabase cannot find public.place_orders(p_items jsonb, p_delivery_location jsonb). Run the complete updated supabase_setup.sql in SQL Editor for the same project, then refresh this page. Details: ${error.message}`
                    : `Could not place your order: ${error.message}`,
                "error"
            );
            return;
        }

        if (
            !Array.isArray(data) ||
            data.length === 0 ||
            data.some(order => typeof order.id !== "string" || typeof order.restaurant !== "string")
        ) {
            throw new Error("The server returned incomplete order confirmations. Your cart has been kept.");
        }

        cart = [];
        updateCart();
        document.getElementById("cart-overlay").classList.remove("active");
        setCartStatus("");
        const orderSummary = data
            .map(order => `${order.restaurant} (#${order.id.slice(0, 8)})`)
            .join(", ");
        setAppStatus(`Order${data.length === 1 ? "" : "s"} placed successfully: ${orderSummary}`, "success");
        const ordersLink = document.createElement("a");
        ordersLink.className = "app-status-link";
        ordersLink.href = "profile.html#orders";
        ordersLink.textContent = "View my orders";
        appStatus.append(" ", ordersLink);
    } catch (error) {
        setCartStatus(`Could not place your order: ${error.message}`, "error");
    } finally {
        checkoutButton.disabled = false;
    }
}

// SEARCH

searchInput.addEventListener("input", () => {
    if (searchInput.value.trim() && selectedCategory !== "All") {
        selectedCategory = "All";
        displayCategories();
        displayCategoryFilters();
    }

    displayFoods();
});
searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && searchInput.value.trim()) {
        event.preventDefault();
        document.getElementById("restaurants").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
});
sortInput.addEventListener("change", () => {
    selectedSort = sortInput.value;
    displayFoods();
});
const citiesGrid = document.getElementById("cities-grid");
const showCitiesButton = document.getElementById("show-cities");
showCitiesButton.addEventListener("click", () => {
    const expanded = !citiesGrid.classList.contains("expanded");
    citiesGrid.classList.toggle("expanded", expanded);
    citiesGrid.querySelectorAll("[data-extra-city]").forEach(city => {
        city.hidden = !expanded;
    });
    showCitiesButton.setAttribute("aria-expanded", String(expanded));
    document.getElementById("show-cities-label").textContent = expanded ? "Show less" : "Show more";
    document.getElementById("show-cities-icon").textContent = expanded ? "⌃" : "⌄";
});
document.querySelectorAll("[data-city]").forEach(cityButton => {
    cityButton.addEventListener("click", () => {
        openLocationDialog(cityButton.dataset.city);
    });
});
locationButton.addEventListener("click", () => openLocationDialog());
document.getElementById("close-location-dialog").addEventListener("click", () => {
    pendingCityNavigation = null;
    locationDialog.close();
});
document.getElementById("save-delivery-location").addEventListener("click", saveDeliveryLocation);
document.getElementById("clear-delivery-location").addEventListener("click", clearDeliveryLocation);
useGpsButton.addEventListener("click", useCurrentGpsLocation);

async function initializeApp() {
    try {
        deliveryLocation = loadDeliveryLocation();
    } catch (error) {
        setLocationStatus(error.message, "error");
    }
    renderDeliveryLocation();
    displayCategories();
    displayCategoryFilters();
    displayFoods();

    if (!menuClient) {
        renderAuthActions();
        setAppStatus(window.foodieSupabaseConfigError, "error");
        return;
    }

    try {
        if (supabaseClient) {
            const { data, error } = await supabaseClient.auth.getSession();

            if (error) {
                throw error;
            }

            currentUser = data.session ? data.session.user : null;
            renderAuthActions();

            supabaseClient.auth.onAuthStateChange((_event, session) => {
                currentUser = session ? session.user : null;
                renderAuthActions();
            });
        } else {
            renderAuthActions();
        }

        const { data: menuItems, error: menuError } = await menuClient
            .from("food_items")
            .select("id, name, price, category, restaurant, is_available")
            .eq("is_available", true)
            .order("id");

        if (menuError) {
            throw new Error(`Could not load the menu: ${menuError.message}`);
        }

        if (!menuItems || menuItems.length === 0) {
            throw new Error("No available dishes were found in the database. Run supabase_setup.sql to add the menu.");
        }

        foods = menuItems.map(item => {
            if (
                !Number.isSafeInteger(item.id) ||
                !Number.isInteger(item.price) ||
                item.price <= 0 ||
                !item.name ||
                !item.category ||
                !item.restaurant
            ) {
                throw new Error(`Menu item ${item.id} has missing or invalid details.`);
            }

            return item;
        });

        menuLoaded = true;
        menuLoadError = null;
        cart = loadCart();
        refreshCategoryViews();
        displayFoods();
        updateCart();

        if (!supabaseClient) {
            return;
        }
    } catch (error) {
        menuLoadError = error.message;
        displayFoods();
        setAppStatus(`Could not load Foodie data: ${error.message}`, "error");
        renderAuthActions();
        return;
    }

    if (new URLSearchParams(window.location.search).get("checkout") === "1") {
        window.history.replaceState({}, "", "index.html");
        await checkout();
    }
}

initializeApp();
