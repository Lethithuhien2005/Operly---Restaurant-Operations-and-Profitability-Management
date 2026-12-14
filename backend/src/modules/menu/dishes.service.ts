import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateDishDto } from './dto/create-dish.dto.js';
import { DishQueryDto } from './dto/dish-query.dto.js';
import { UpdateDishDto } from './dto/update-dish.dto.js';

@Injectable()
export class DishesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateDishDto) {
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new NotFoundException(
        `Category with ID "${dto.categoryId}" was not found`,
      );
    }

    return this.prisma.menuItem.create({
      data: {
        categoryId: dto.categoryId,
        name: dto.name,
        description: dto.description,
        price: dto.price,
        costPrice: dto.costPrice ?? null,
        imageUrl: dto.imageUrl,
        isAvailable: dto.isAvailable ?? true,
        isRecommendable: dto.isRecommendable ?? true,
      },
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
    });
  }

  async findAll(query: DishQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.isAvailable !== undefined ? { isAvailable: query.isAvailable } : {}),
      ...(query.isRecommendable !== undefined
        ? { isRecommendable: query.isRecommendable }
        : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.menuItem.findMany({
        where,
        skip,
        take: limit,
        include: {
          category: {
            select: { id: true, name: true },
          },
          _count: {
            select: { recipes: true },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.menuItem.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async recommendationsForCustomer(customerId?: string) {
    const [history, menu, sales] = await Promise.all([
      customerId
        ? this.prisma.orderItem.findMany({
            where: { order: { customerId } },
            include: { menuItem: { select: { id: true, categoryId: true } } },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
        : Promise.resolve([]),
      this.prisma.menuItem.findMany({
        where: { isAvailable: true },
        include: { category: { select: { id: true, name: true } } },
        orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.orderItem.findMany({
        select: { menuItemId: true, quantity: true },
      }),
    ]);

    const boughtIds = new Set(history.map((item) => item.menuItemId));
    const categoryCounts = new Map<string, number>();
    const salesCounts = new Map<string, number>();
    for (const item of history) {
      categoryCounts.set(item.menuItem.categoryId, (categoryCounts.get(item.menuItem.categoryId) || 0) + item.quantity);
    }
    for (const item of sales) {
      salesCounts.set(item.menuItemId, (salesCounts.get(item.menuItemId) || 0) + item.quantity);
    }

    const maxSales = Math.max(1, ...salesCounts.values());
    return menu
      .filter((dish) => !boughtIds.has(dish.id))
      .map((dish) => {
        const affinity = categoryCounts.get(dish.categoryId) || 0;
        const popularity = salesCounts.get(dish.id) || 0;
        const matchScore = Math.min(99, Math.round(55 + Math.min(25, affinity * 5) + (popularity / maxSales) * 19));
        return {
          ...dish,
          matchScore,
          recommendationReason: affinity > 0
            ? `Popular in ${dish.category.name}, a category you have ordered before`
            : 'Popular with customers based on completed menu item sales',
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore || (salesCounts.get(b.id) || 0) - (salesCounts.get(a.id) || 0))
      .slice(0, 8);
  }

  async getBestSellers(limit = 6) {
    const [menu, orderItems] = await Promise.all([
      this.prisma.menuItem.findMany({
        where: { isAvailable: true },
        include: { category: { select: { id: true, name: true } } },
      }),
      this.prisma.orderItem.findMany({
        where: {
          itemStatus: { not: 'REJECTED' },
          order: { status: { not: 'CANCELLED' } },
        },
        select: {
          menuItemId: true,
          quantity: true,
          unitPrice: true,
        },
      }),
    ]);

    const statsMap = new Map<string, { totalSold: number; totalRevenue: number }>();
    for (const oi of orderItems) {
      const prev = statsMap.get(oi.menuItemId) || { totalSold: 0, totalRevenue: 0 };
      const qty = Number(oi.quantity || 0);
      prev.totalSold += qty;
      prev.totalRevenue += Number(oi.unitPrice || 0) * qty;
      statsMap.set(oi.menuItemId, prev);
    }

    return menu
      .map((dish) => {
        const stats = statsMap.get(dish.id) || { totalSold: 0, totalRevenue: 0 };
        return {
          ...dish,
          price: Number(dish.price),
          totalSold: stats.totalSold,
          totalRevenue: stats.totalRevenue,
        };
      })
      .filter((dish) => dish.totalSold > 0)
      .sort((a, b) => b.totalSold - a.totalSold || b.totalRevenue - a.totalRevenue)
      .slice(0, limit);
  }

  async findByCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      throw new NotFoundException(
        `Category with ID "${categoryId}" was not found`,
      );
    }

    return this.prisma.menuItem.findMany({
      where: { categoryId },
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const dish = await this.prisma.menuItem.findUnique({
      where: { id },
      include: {
        category: true,
        recipes: {
          include: {
            inventoryItem: true,
          },
        },
        _count: {
          select: {
            orderItems: true,
          },
        },
      },
    });

    if (!dish) {
      throw new NotFoundException(`Dish with ID "${id}" was not found`);
    }

    return dish;
  }

  async update(id: string, dto: UpdateDishDto) {
    await this.findOne(id);

    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category) {
        throw new NotFoundException(
          `Target category with ID "${dto.categoryId}" was not found`,
        );
      }
    }

    return this.prisma.menuItem.update({
      where: { id },
      data: {
        ...dto,
      },
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
    });
  }

  async toggleAvailability(id: string, isAvailable: boolean) {
    await this.findOne(id);

    return this.prisma.menuItem.update({
      where: { id },
      data: { isAvailable },
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
    });
  }

  async remove(id: string) {
    const dish = await this.findOne(id);

    if (dish._count.orderItems > 0) {
      throw new BadRequestException(
        `Cannot delete dish "${dish.name}": It has been referenced in ${dish._count.orderItems} past or active order items. Set availability to false instead.`,
      );
    }

    return this.prisma.menuItem.delete({
      where: { id },
    });
  }
}
