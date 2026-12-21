
import express from 'express';
import cors from 'cors';
import * as cheerio from 'cheerio';

const app = express();
const PORT = 5000;

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

const allowedDomains = [
  'amazon.in',
  'amazon.com',
  'flipkart.com',
  'croma.com',
  'reliancedigital.in'
];

function validateUrl(value) {
  let url;

  try {
    url = new URL(value);
  } catch {
    throw new Error('Please enter a valid product URL.');
  }

  if (url.protocol !== 'https:') {
    throw new Error('Only HTTPS product links are supported.');
  }

  const hostname = url.hostname.toLowerCase();

  if (!allowedDomains.some(domain => hostname === domain || hostname.endsWith(`.${domain}`))) {
    throw new Error('This website is not supported yet.');
  }

  return url;
}

function findProduct(data) {
  if (!data || typeof data !== 'object') return null;

  if (Array.isArray(data)) {
    for (const item of data) {
      const result = findProduct(item);
      if (result) return result;
    }
    return null;
  }

  const types = Array.isArray(data['@type'])
    ? data['@type']
    : [data['@type']];

  if (types.some(type => String(type).toLowerCase() === 'product')) {
    return data;
  }

  if (data['@graph']) {
    const result = findProduct(data['@graph']);
    if (result) return result;
  }

  for (const value of Object.values(data)) {
    if (value && typeof value === 'object') {
      const result = findProduct(value);
      if (result) return result;
    }
  }

  return null;
}

function getText(value) {
  if (!value) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return getText(value[0]);
  return getText(value.name || value.value || value['@value']);
}

function getOffer(product) {
  const offers = product.offers;
  return Array.isArray(offers) ? offers[0] : offers || {};
}

function getImage(product, $) {
  const image = getText(product.image);

  if (image) {
    try {
      return new URL(image, $.url()).href;
    } catch {
      return '';
    }
  }

  return $('meta[property="og:image"]').attr('content') || '';
}

function getBrand(product, $) {
  return getText(product.brand) ||
    $('meta[property="product:brand"]').attr('content') ||
    '';
}

function getPrice(product, $, offer) {
  const structuredPrice = Number(offer.price || offer.lowPrice);

  if (structuredPrice > 0) return structuredPrice;

  const metaPrice = Number(
    $('meta[property="product:price:amount"]').attr('content')
  );

  return metaPrice > 0 ? metaPrice : 0;
}

function getRating(product, $) {
  const rating = product.aggregateRating?.ratingValue ||
    $('meta[itemprop="ratingValue"]').attr('content');

  const value = Number(rating);

  return value >= 0 && value <= 5 ? value : 0;
}

function getSpecifications(product, $) {
  const text = $('body').text();
  const getMatch = pattern => text.match(pattern)?.[1]?.trim() || '';

  return {
    processor: getMatch(/(?:Processor|CPU)\s*[:\-]?\s*([^\n|]{2,65})/i),
    ram: getMatch(/RAM\s*[:\-]?\s*([0-9]+\s*(?:GB|MB))/i),
    storage: getMatch(/(?:Storage|Internal Storage)\s*[:\-]?\s*([0-9]+\s*(?:GB|TB))/i),
    battery: getMatch(/Battery\s*[:\-]?\s*([0-9]+\s*mAh|[0-9]+\s*hours?)/i),
    display: getMatch(/Display\s*[:\-]?\s*([0-9.]+\s*(?:inches|inch|cm))/i)
  };
}

async function fetchPage(url) {
  let currentUrl = url;

  for (let attempt = 0; attempt < 5; attempt++) {
    validateUrl(currentUrl.href);

    const response = await fetch(currentUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ProductComparisonStudio/1.0)',
        'Accept': 'text/html,application/xhtml+xml'
      }
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');

      if (!location) throw new Error('The retailer returned an invalid redirect.');

      currentUrl = new URL(location, currentUrl);
      continue;
    }

    if (!response.ok) {
      throw new Error(`The retailer returned HTTP ${response.status}.`);
    }

    const contentType = response.headers.get('content-type') || '';

    if (!contentType.includes('text/html')) {
      throw new Error('The supplied link did not return a product webpage.');
    }

    return await response.text();
  }

  throw new Error('Too many redirects from the retailer.');
}

app.post('/api/extract', async (req, res) => {
  try {
    const { url: submittedUrl } = req.body;

    if (!submittedUrl || typeof submittedUrl !== 'string') {
      return res.status(400).json({ error: 'Please provide a product URL.' });
    }

    const url = validateUrl(submittedUrl.trim());
    const html = await fetchPage(url);
    const $ = cheerio.load(html);

    const structuredProducts = [];

    $('script[type="application/ld+json"]').each((_, element) => {
      try {
        const data = JSON.parse($(element).contents().text());
        const product = findProduct(data);

        if (product) structuredProducts.push(product);
      } catch {
        return;
      }
    });

    const product = structuredProducts[0] || {};
    const offer = getOffer(product);

    const name = getText(product.name) ||
      $('meta[property="og:title"]').attr('content') ||
      $('title').text().trim();

    const brand = getBrand(product, $);
    const price = getPrice(product, $, offer);
    const rating = getRating(product, $);
    const image = getImage(product, $);
    const specifications = getSpecifications(product, $);

    if (!name) {
      return res.status(422).json({
        error: 'Product details could not be identified on this page. Please enter the details manually.'
      });
    }

    const categoryText = `${product.category || ''} ${name}`.toLowerCase();

    let category = 'Other';

    if (/phone|smartphone|iphone|galaxy|pixel/.test(categoryText)) {
      category = 'Smartphones';
    } else if (/laptop|macbook|notebook/.test(categoryText)) {
      category = 'Laptops';
    } else if (/tablet|ipad/.test(categoryText)) {
      category = 'Tablets';
    } else if (/headphone|earbud|earphone/.test(categoryText)) {
      category = 'Headphones';
    } else if (/watch/.test(categoryText)) {
      category = 'Smartwatches';
    }

    res.json({
      product: {
        name,
        brand,
        category,
        price,
        rating,
        image,
        url: url.href,
        ...specifications
      },
      needsReview: !price || !brand || !rating
    });
  } catch (error) {
    res.status(422).json({
      error: error.name === 'TimeoutError'
        ? 'The retailer took too long to respond. Try again or enter the details manually.'
        : error.message || 'Product extraction failed.'
    });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'Product Comparison Studio API is running.' });
});

app.listen(PORT, () => {
  console.log(`Product Comparison Studio API running on port ${PORT}`);
});
