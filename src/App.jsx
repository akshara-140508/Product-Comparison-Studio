
import { useEffect, useMemo, useState } from 'react';
import './App.css';

const initialProducts = [
  { id: 1, name: 'iPhone 16', brand: 'Apple', category: 'Smartphones', price: 79900, rating: 4.7, processor: 'A18 Bionic', ram: '8 GB', storage: '128 GB', battery: '3561 mAh', display: '6.1 inches' },
  { id: 2, name: 'Galaxy S25', brand: 'Samsung', category: 'Smartphones', price: 74999, rating: 4.6, processor: 'Snapdragon 8 Elite', ram: '12 GB', storage: '256 GB', battery: '4000 mAh', display: '6.2 inches' },
  { id: 3, name: 'Pixel 9', brand: 'Google', category: 'Smartphones', price: 69999, rating: 4.5, processor: 'Google Tensor G4', ram: '12 GB', storage: '256 GB', battery: '4700 mAh', display: '6.3 inches' },
  { id: 4, name: 'MacBook Air M4', brand: 'Apple', category: 'Laptops', price: 99900, rating: 4.8, processor: 'Apple M4', ram: '16 GB', storage: '256 GB', battery: '18 hours', display: '13.6 inches' },
  { id: 5, name: 'Dell Inspiron 14', brand: 'Dell', category: 'Laptops', price: 64990, rating: 4.3, processor: 'Intel Core i5', ram: '16 GB', storage: '512 GB', battery: '10 hours', display: '14 inches' },
  { id: 6, name: 'HP Pavilion Plus', brand: 'HP', category: 'Laptops', price: 72990, rating: 4.4, processor: 'Intel Core Ultra 5', ram: '16 GB', storage: '512 GB', battery: '9 hours', display: '14 inches' }
];

const emptyForm = {
  name: '',
  brand: '',
  category: 'Smartphones',
  price: '',
  rating: '',
  processor: '',
  ram: '',
  storage: '',
  battery: '',
  display: ''
};

const specificationRows = [
  ['Brand', 'brand'],
  ['Category', 'category'],
  ['Price', 'price'],
  ['Rating', 'rating'],
  ['Processor', 'processor'],
  ['RAM', 'ram'],
  ['Storage', 'storage'],
  ['Battery', 'battery'],
  ['Display', 'display']
];

function formatPrice(price) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(price);
}

function getScore(product, products) {
  const lowestPrice = Math.min(...products.map(item => Number(item.price)));
  const priceScore = lowestPrice / Number(product.price) * 30;
  const ratingScore = Number(product.rating) / 5 * 70;
  return Math.round(priceScore + ratingScore);
}

function App() {
  const [products, setProducts] = useState(() => {
    try {
      const saved = localStorage.getItem('product-studio-products');
      return saved ? JSON.parse(saved) : initialProducts;
    } catch {
      return initialProducts;
    }
  });

  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [productUrl, setProductUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [extractedProduct, setExtractedProduct] = useState(null);
  const [extractError, setExtractError] = useState('');

  useEffect(() => {
    localStorage.setItem('product-studio-products', JSON.stringify(products));
  }, [products]);

  const categories = ['All', ...new Set(products.map(product => product.category))];

  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      const matchesSearch = `${product.name} ${product.brand} ${product.category}`
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesCategory = category === 'All' || product.category === category;

      return matchesSearch && matchesCategory;
    });
  }, [products, search, category]);

  const comparedProducts = selected
    .map(id => products.find(product => product.id === id))
    .filter(Boolean);

  const winner = comparedProducts.length > 1
    ? [...comparedProducts].sort(
        (a, b) => getScore(b, comparedProducts) - getScore(a, comparedProducts)
      )[0]
    : null;

  function toggleCompare(id) {
    setSelected(current => {
      if (current.includes(id)) {
        return current.filter(item => item !== id);
      }

      if (current.length >= 3) {
        setMessage('You can compare up to three products at a time.');
        return current;
      }

      setMessage('');
      return [...current, id];
    });
  }

  function updateForm(event) {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
  }

  function addProduct(event) {
    event.preventDefault();

    const newProduct = {
      ...form,
      id: Date.now(),
      price: Number(form.price),
      rating: Number(form.rating)
    };

    saveProduct(newProduct);
    setForm(emptyForm);
    setShowForm(false);
  }

  function saveProduct(product) {
    const newProduct = {
      ...product,
      id: Date.now(),
      price: Number(product.price) || 0,
      rating: Number(product.rating) || 0
    };

    setProducts(current => [...current, newProduct]);
    setCategory('All');
    setSearch('');
    setMessage(`${newProduct.name} added to your collection.`);
    setExtractedProduct(null);
    setProductUrl('');
  }

  async function extractProduct() {
    if (!productUrl.trim()) {
      setExtractError('Please paste a product link.');
      return;
    }

    setLoading(true);
    setExtractError('');
    setExtractedProduct(null);

    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: productUrl.trim() })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not extract product information.');
      }

      setExtractedProduct(data.product);
      setForm({
        ...emptyForm,
        ...data.product,
        price: data.product.price || '',
        rating: data.product.rating || ''
      });

      if (data.needsReview) {
        setExtractError('Some details could not be retrieved. Review and complete the missing fields.');
      }
    } catch (error) {
      setExtractError(error.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function addExtractedProduct(event) {
    event.preventDefault();
    saveProduct(form);
  }

  function deleteProduct(id) {
    setProducts(current => current.filter(product => product.id !== id));
    setSelected(current => current.filter(item => item !== id));
    setMessage('Product removed.');
  }

  function clearComparison() {
    setSelected([]);
    setMessage('');
  }

  function openManualForm() {
    setForm(emptyForm);
    setExtractedProduct(null);
    setExtractError('');
    setShowForm(true);
  }

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brand-icon">P</span>
          <span>Product Comparison Studio</span>
        </a>

        <nav className="nav-links">
          <a href="#products">Products</a>
          <a href="#comparison">Comparison</a>
        </nav>

        <button className="add-button" onClick={openManualForm}>
          <span>+</span> Add Product
        </button>
      </header>

      <main>
        <section className="hero">
          <div className="hero-content">
            <span className="eyebrow">SMARTER PRODUCT DECISIONS</span>
            <h1>Compare products.<br /><span>Choose with confidence.</span></h1>
            <p>
              Explore product specifications, compare features side by side,
              and find the right option for your needs.
            </p>
            <a className="hero-button" href="#products">
              Explore Products <span>→</span>
            </a>
          </div>

          <div className="hero-visual">
            <div className="visual-card visual-card-back">
              <span className="visual-label">PRODUCT B</span>
              <div className="visual-shape shape-two">B</div>
              <span className="visual-line"></span>
              <span className="visual-line short"></span>
            </div>

            <div className="visual-card visual-card-front">
              <span className="visual-label">PRODUCT A</span>
              <div className="visual-shape shape-one">A</div>
              <div className="visual-price">₹79,900</div>
              <span className="visual-rating">★★★★★</span>
            </div>

            <div className="compare-symbol">VS</div>
          </div>
        </section>

        <section className="stats">
          <div className="stat-item">
            <span className="stat-number">{products.length}</span>
            <span className="stat-label">Available products</span>
          </div>
          <div className="stat-item">
            <span className="stat-number">{categories.length - 1}</span>
            <span className="stat-label">Categories</span>
          </div>
          <div className="stat-item">
            <span className="stat-number">{selected.length}/3</span>
            <span className="stat-label">Products selected</span>
          </div>
        </section>

        <section className="link-import-section">
          <div className="link-import-heading">
            <span className="eyebrow">QUICK PRODUCT IMPORT</span>
            <h2>Compare using product links</h2>
            <p>Paste a supported retailer link to try automatic product extraction.</p>
          </div>

          <div className="link-import-form">
            <div className="link-input">
              <span>↗</span>
              <input
                type="url"
                placeholder="Paste an Amazon, Flipkart or retailer product URL..."
                value={productUrl}
                onChange={event => setProductUrl(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter') extractProduct();
                }}
              />
            </div>

            <button
              className="add-button extract-button"
              onClick={extractProduct}
              disabled={loading}
            >
              {loading ? 'Extracting...' : 'Extract Product'}
            </button>
          </div>

          <div className="supported-sites">
            Supported retailers: Amazon, Flipkart, Croma and Reliance Digital
          </div>

          {extractError && (
            <div className="extract-message">{extractError}</div>
          )}

          {extractedProduct && (
            <form className="extracted-product" onSubmit={addExtractedProduct}>
              <div className="extracted-heading">
                <div>
                  <span className="eyebrow">EXTRACTED PRODUCT</span>
                  <h3>Review product information</h3>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setExtractedProduct(null)}
                >
                  ×
                </button>
              </div>

              <div className="form-grid">
                <label>
                  Product name
                  <input name="name" value={form.name} onChange={updateForm} required />
                </label>

                <label>
                  Brand
                  <input name="brand" value={form.brand} onChange={updateForm} />
                </label>

                <label>
                  Category
                  <select name="category" value={form.category} onChange={updateForm}>
                    <option>Smartphones</option>
                    <option>Laptops</option>
                    <option>Tablets</option>
                    <option>Headphones</option>
                    <option>Smartwatches</option>
                    <option>Other</option>
                  </select>
                </label>

                <label>
                  Price (₹)
                  <input name="price" type="number" min="0" value={form.price} onChange={updateForm} />
                </label>

                <label>
                  Rating (out of 5)
                  <input name="rating" type="number" min="0" max="5" step="0.1" value={form.rating} onChange={updateForm} />
                </label>

                <label>
                  Processor
                  <input name="processor" value={form.processor} onChange={updateForm} />
                </label>

                <label>
                  RAM
                  <input name="ram" value={form.ram} onChange={updateForm} />
                </label>

                <label>
                  Storage
                  <input name="storage" value={form.storage} onChange={updateForm} />
                </label>

                <label>
                  Battery
                  <input name="battery" value={form.battery} onChange={updateForm} />
                </label>

                <label>
                  Display
                  <input name="display" value={form.display} onChange={updateForm} />
                </label>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => setExtractedProduct(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="add-button">
                  Add to Collection
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="products-section" id="products">
          <div className="section-heading">
            <div>
              <span className="eyebrow">PRODUCT COLLECTION</span>
              <h2>Explore products</h2>
              <p>Find products and select up to three to compare.</p>
            </div>
            <button className="outline-button" onClick={openManualForm}>
              + Add a product manually
            </button>
          </div>

          <div className="filters">
            <div className="search-box">
              <span>⌕</span>
              <input
                type="text"
                placeholder="Search products or brands..."
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
              {search && (
                <button onClick={() => setSearch('')} aria-label="Clear search">×</button>
              )}
            </div>

            <select value={category} onChange={event => setCategory(event.target.value)}>
              {categories.map(item => (
                <option key={item} value={item}>
                  {item === 'All' ? 'All categories' : item}
                </option>
              ))}
            </select>
          </div>

          {message && <div className="message">{message}</div>}

          <div className="product-grid">
            {filteredProducts.map(product => {
              const isSelected = selected.includes(product.id);

              return (
                <article
                  className={`product-card ${isSelected ? 'selected-card' : ''}`}
                  key={product.id}
                >
                  <div className="product-card-top">
                    <span className="category-tag">{product.category}</span>
                    <button
                      className="delete-button"
                      onClick={() => deleteProduct(product.id)}
                      aria-label={`Delete ${product.name}`}
                    >
                      ×
                    </button>
                  </div>

                  <div className="product-art">
                    {product.image ? (
                      <img src={product.image} alt={product.name} />
                    ) : (
                      <div className="product-art-circle">
                        {product.category === 'Laptops' ? '▱' : '▯'}
                      </div>
                    )}
                  </div>

                  <div className="product-details">
                    <span className="product-brand">{product.brand || 'Brand not specified'}</span>
                    <h3>{product.name}</h3>

                    <div className="product-rating">
                      <span>★</span> {Number(product.rating).toFixed(1)}
                      <span className="rating-out-of">/ 5</span>
                    </div>

                    <div className="product-price">
                      {product.price ? formatPrice(product.price) : 'Price unavailable'}
                    </div>

                    <div className="mini-specs">
                      <span>{product.processor || 'Processor not specified'}</span>
                      <span>{product.ram || 'RAM not specified'}</span>
                      <span>{product.storage || 'Storage not specified'}</span>
                    </div>

                    <button
                      className={isSelected ? 'compare-button active' : 'compare-button'}
                      onClick={() => toggleCompare(product.id)}
                    >
                      {isSelected ? '✓ Added to comparison' : '+ Compare product'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredProducts.length === 0 && (
            <div className="empty-state">
              <div>⌕</div>
              <h3>No products found</h3>
              <p>Try another search term or category.</p>
              <button
                className="outline-button"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </section>

        <section className="comparison-section" id="comparison">
          <div className="section-heading">
            <div>
              <span className="eyebrow">SIDE-BY-SIDE ANALYSIS</span>
              <h2>Product comparison</h2>
              <p>Review the specifications and find your best match.</p>
            </div>

            {selected.length > 0 && (
              <button className="outline-button" onClick={clearComparison}>
                Clear selection
              </button>
            )}
          </div>

          {comparedProducts.length === 0 ? (
            <div className="comparison-empty">
              <div className="empty-icon">⇄</div>
              <h3>Your comparison starts here</h3>
              <p>Select products from the collection above to compare their features.</p>
              <a href="#products" className="text-link">Browse products →</a>
            </div>
          ) : (
            <>
              <div className="comparison-count">
                Comparing {comparedProducts.length} of 3 products
              </div>

              <div className="table-wrapper">
                <table className="comparison-table">
                  <thead>
                    <tr>
                      <th>Specifications</th>
                      {comparedProducts.map(product => (
                        <th key={product.id}>
                          <div className="table-product-name">{product.name}</div>
                          <div className="table-product-brand">{product.brand}</div>
                          <button className="remove-compare" onClick={() => toggleCompare(product.id)}>
                            Remove
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {specificationRows.map(([label, key]) => (
                      <tr key={key}>
                        <td className="spec-label">{label}</td>
                        {comparedProducts.map(product => (
                          <td key={product.id}>
                            {key === 'price'
                              ? product.price ? formatPrice(product.price) : 'Not available'
                              : key === 'rating'
                                ? product.rating ? `★ ${Number(product.rating).toFixed(1)} / 5` : 'Not available'
                                : product[key] || 'Not specified'}
                          </td>
                        ))}
                      </tr>
                    ))}

                    <tr className="score-row">
                      <td className="spec-label">Overall score</td>
                      {comparedProducts.map(product => (
                        <td key={product.id}>
                          <span className="score-value">
                            {product.price && product.rating
                              ? `${getScore(product, comparedProducts)}/100`
                              : 'Insufficient data'}
                          </span>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              {winner && (
                <div className="winner-panel">
                  <div className="winner-icon">★</div>
                  <div>
                    <span className="eyebrow">HIGHEST OVERALL SCORE</span>
                    <h3>{winner.name}</h3>
                    <p>
                      {winner.brand} has the highest score based on its rating
                      and price among the selected products.
                    </p>
                  </div>
                  <div className="winner-score">
                    {getScore(winner, comparedProducts)}
                    <span>/100</span>
                  </div>
                </div>
              )}

              <p className="score-note">
                Scores use a 70% customer-rating weight and a 30% price-value
                weight. They are comparison estimates, not independent product reviews.
              </p>
            </>
          )}
        </section>
      </main>

      <footer className="footer">
        <div className="footer-brand">Product Comparison Studio</div>
        <p>Make informed choices with clearer comparisons.</p>
        <span>© 2026 Product Comparison Studio</span>
      </footer>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={event => event.stopPropagation()}>
            <div className="modal-heading">
              <div>
                <span className="eyebrow">PRODUCT COLLECTION</span>
                <h2>Add a product manually</h2>
                <p>Enter the product details below.</p>
              </div>
              <button className="modal-close" onClick={() => setShowForm(false)}>×</button>
            </div>

            <form onSubmit={addProduct}>
              <div className="form-grid">
                <label>Product name
                  <input name="name" value={form.name} onChange={updateForm} required />
                </label>
                <label>Brand
                  <input name="brand" value={form.brand} onChange={updateForm} required />
                </label>
                <label>Category
                  <select name="category" value={form.category} onChange={updateForm}>
                    <option>Smartphones</option>
                    <option>Laptops</option>
                    <option>Tablets</option>
                    <option>Headphones</option>
                    <option>Smartwatches</option>
                    <option>Other</option>
                  </select>
                </label>
                <label>Price (₹)
                  <input name="price" type="number" min="1" value={form.price} onChange={updateForm} required />
                </label>
                <label>Rating (out of 5)
                  <input name="rating" type="number" min="0" max="5" step="0.1" value={form.rating} onChange={updateForm} required />
                </label>
                <label>Processor
                  <input name="processor" value={form.processor} onChange={updateForm} />
                </label>
                <label>RAM
                  <input name="ram" value={form.ram} onChange={updateForm} />
                </label>
                <label>Storage
                  <input name="storage" value={form.storage} onChange={updateForm} />
                </label>
                <label>Battery
                  <input name="battery" value={form.battery} onChange={updateForm} />
                </label>
                <label>Display
                  <input name="display" value={form.display} onChange={updateForm} />
                </label>
              </div>

              <div className="modal-actions">
                <button type="button" className="cancel-button" onClick={() => setShowForm(false)}>
                  Cancel
                </button>
                <button type="submit" className="add-button">
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
